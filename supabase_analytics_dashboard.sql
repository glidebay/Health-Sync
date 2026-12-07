-- ============================================================================
-- GLIDEBAY HEALTHSYNC · SINGLE-CALL ANALYTICS DASHBOARD SETUP & RPC
-- Replaces 11 client-side Supabase queries in AnalyticsView.tsx with 1 RPC call.
-- Safe to run multiple times (idempotent).
-- ============================================================================

-- 1. Ensure required analytics columns exist on public.appointments
ALTER TABLE public.appointments
  ADD COLUMN IF NOT EXISTS started_at timestamptz,
  ADD COLUMN IF NOT EXISTS completed_at timestamptz,
  ADD COLUMN IF NOT EXISTS consultation_duration_mins integer,
  ADD COLUMN IF NOT EXISTS booking_channel text,
  ADD COLUMN IF NOT EXISTS cancellation_reason text,
  ADD COLUMN IF NOT EXISTS clinical_notes text;

CREATE INDEX IF NOT EXISTS idx_appointments_clinic_scheduled
  ON public.appointments (clinic_id, scheduled_time);

CREATE INDEX IF NOT EXISTS idx_appointments_location_scheduled
  ON public.appointments (location_id, scheduled_time);

-- 2. Ensure public.appointment_logs exists for late/leave/reallocation analytics
CREATE TABLE IF NOT EXISTS public.appointment_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id uuid REFERENCES public.appointments(id) ON DELETE CASCADE,
  action text,
  reason text,
  logged_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_appointment_logs_appt_id
  ON public.appointment_logs (appointment_id);

-- 3. Ensure whatsapp_requests has location_id & preferred_date if table exists
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'whatsapp_requests'
  ) THEN
    ALTER TABLE public.whatsapp_requests
      ADD COLUMN IF NOT EXISTS location_id text,
      ADD COLUMN IF NOT EXISTS preferred_date text;
  END IF;
END $$;

-- 4. Drop any conflicting overloads of get_full_analytics_dashboard
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT oid::regprocedure AS func_sig
    FROM pg_proc
    WHERE proname = 'get_full_analytics_dashboard'
      AND pronamespace = 'public'::regnamespace
  LOOP
    EXECUTE 'DROP FUNCTION ' || r.func_sig || ' CASCADE;';
  END LOOP;
END $$;

-- 5. Create canonical single-call get_full_analytics_dashboard RPC
CREATE OR REPLACE FUNCTION public.get_full_analytics_dashboard(
  p_clinic_id         text DEFAULT NULL,
  p_location_id       text DEFAULT NULL,
  p_doctor_id         uuid DEFAULT NULL,
  p_logged_doctor_id  uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $func$
#variable_conflict use_column
DECLARE
  v_six_months_start timestamptz;
  v_eff_doctor_id text := COALESCE(p_doctor_id::text, p_logged_doctor_id::text);
  v_clinic_id text := NULLIF(BTRIM(p_clinic_id), '');
  v_location_id text := NULLIF(BTRIM(p_location_id), '');

  v_branches jsonb := '[]'::jsonb;
  v_doctors jsonb := '[]'::jsonb;
  v_appointments jsonb := '[]'::jsonb;
  v_appointment_logs jsonb := '[]'::jsonb;
  v_whatsapp_requests jsonb := '[]'::jsonb;
  v_prescribed_meds jsonb := '[]'::jsonb;
  v_inventory jsonb := '[]'::jsonb;
  v_medicines jsonb := '[]'::jsonb;
  v_medicine_batches jsonb := '[]'::jsonb;
  v_stock_movements jsonb := '[]'::jsonb;
  v_avg_duration integer := 0;
BEGIN
  v_six_months_start := (
    date_trunc('month', (now() AT TIME ZONE 'Asia/Kolkata')) - interval '5 months'
  ) AT TIME ZONE 'Asia/Kolkata';

  -- 1. Clinic Branches
  SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
  INTO v_branches
  FROM (
    SELECT id, branch_name, clinic_id, is_active
    FROM public.clinic_locations
    WHERE COALESCE(is_active, true) = true
      AND (
        (v_clinic_id IS NOT NULL AND clinic_id::text = v_clinic_id)
        OR (v_clinic_id IS NULL AND v_location_id IS NOT NULL AND id::text = v_location_id)
        OR (v_clinic_id IS NULL AND v_location_id IS NULL)
      )
    ORDER BY branch_name ASC
  ) t;

  -- 2. Doctors
  SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
  INTO v_doctors
  FROM (
    SELECT id, full_name, COALESCE(daily_quota, 30) AS daily_quota, clinic_id, location_id
    FROM public.doctors
    WHERE COALESCE(is_deleted, false) = false
      AND (
        (v_clinic_id IS NOT NULL AND clinic_id::text = v_clinic_id)
        OR (v_clinic_id IS NULL AND v_location_id IS NOT NULL AND location_id::text = v_location_id)
        OR (v_clinic_id IS NULL AND v_location_id IS NULL)
      )
    ORDER BY full_name ASC
  ) t;

  -- 3. Appointments (last 6 months, limit 5000)
  SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
  INTO v_appointments
  FROM (
    SELECT
      id,
      patient_id,
      clinic_id,
      location_id,
      doctor_id,
      status,
      scheduled_time,
      created_at,
      started_at,
      completed_at,
      consultation_duration_mins,
      cancellation_reason,
      visit_type,
      booking_channel,
      clinical_notes,
      next_visit_date
    FROM public.appointments
    WHERE COALESCE(scheduled_time, created_at) >= v_six_months_start
      AND (
        (v_clinic_id IS NOT NULL AND clinic_id::text = v_clinic_id)
        OR (v_clinic_id IS NULL AND v_location_id IS NOT NULL AND location_id::text = v_location_id)
        OR (v_clinic_id IS NULL AND v_location_id IS NULL)
      )
      AND (v_eff_doctor_id IS NULL OR doctor_id::text = v_eff_doctor_id)
    ORDER BY COALESCE(scheduled_time, created_at) ASC
    LIMIT 5000
  ) t;

  -- 4. Avg Consultation Duration (minutes)
  SELECT COALESCE(ROUND(AVG(dur))::integer, 0)
  INTO v_avg_duration
  FROM (
    SELECT
      CASE
        WHEN started_at IS NOT NULL AND completed_at IS NOT NULL AND completed_at > started_at
          AND EXTRACT(EPOCH FROM (completed_at - started_at)) / 60.0 BETWEEN 1 AND 180
          THEN EXTRACT(EPOCH FROM (completed_at - started_at)) / 60.0
        WHEN consultation_duration_mins IS NOT NULL AND consultation_duration_mins > 0
          THEN consultation_duration_mins::numeric
        ELSE NULL
      END AS dur
    FROM public.appointments
    WHERE LOWER(COALESCE(status, '')) = 'completed'
      AND COALESCE(scheduled_time, created_at) >= v_six_months_start
      AND (
        (v_clinic_id IS NOT NULL AND clinic_id::text = v_clinic_id)
        OR (v_clinic_id IS NULL AND v_location_id IS NOT NULL AND location_id::text = v_location_id)
        OR (v_clinic_id IS NULL AND v_location_id IS NULL)
      )
      AND (v_eff_doctor_id IS NULL OR doctor_id::text = v_eff_doctor_id)
  ) sub
  WHERE dur IS NOT NULL;

  -- 5. Appointment Logs (late / leave / reassigned)
  BEGIN
    SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
    INTO v_appointment_logs
    FROM (
      SELECT l.appointment_id, l.reason, l.action, l.logged_at
      FROM public.appointment_logs l
      WHERE (l.logged_at IS NULL OR l.logged_at >= v_six_months_start)
        AND (
          LOWER(COALESCE(l.reason, '')) LIKE '%late%'
          OR LOWER(COALESCE(l.reason, '')) LIKE '%leave%'
          OR LOWER(COALESCE(l.action, '')) LIKE '%reassigned%'
        )
      ORDER BY l.logged_at DESC NULLS LAST
      LIMIT 3000
    ) t;
  EXCEPTION WHEN undefined_table OR undefined_column THEN
    v_appointment_logs := '[]'::jsonb;
  END;

  -- 6. WhatsApp Requests (link conversion)
  BEGIN
    SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
    INTO v_whatsapp_requests
    FROM (
      SELECT created_at, preferred_date, status, location_id
      FROM public.whatsapp_requests
      WHERE created_at >= v_six_months_start
        AND (v_location_id IS NULL OR location_id::text = v_location_id)
      ORDER BY created_at DESC
      LIMIT 3000
    ) t;
  EXCEPTION WHEN undefined_table OR undefined_column THEN
    v_whatsapp_requests := '[]'::jsonb;
  END;

  -- 7. Prescribed Medications
  BEGIN
    SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
    INTO v_prescribed_meds
    FROM (
      SELECT pm.appointment_id, pm.inventory_id, pm.dispensed_quantity, pm.medicine_name, pm.created_at
      FROM public.prescribed_medications pm
      WHERE COALESCE(pm.dispensed_quantity, 0) > 0
        AND (pm.created_at IS NULL OR pm.created_at >= v_six_months_start)
      LIMIT 5000
    ) t;
  EXCEPTION WHEN undefined_table OR undefined_column THEN
    v_prescribed_meds := '[]'::jsonb;
  END;

  -- 8. Inventory
  BEGIN
    SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
    INTO v_inventory
    FROM (
      SELECT id, clinic_id, location_id, brand_name, generic_name, stock_quantity, unit_price, purchase_price
      FROM public.inventory
      WHERE (v_clinic_id IS NULL OR clinic_id IS NULL OR clinic_id::text = v_clinic_id)
      LIMIT 2000
    ) t;
  EXCEPTION WHEN undefined_table OR undefined_column THEN
    v_inventory := '[]'::jsonb;
  END;

  -- 9. Medicines
  BEGIN
    SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
    INTO v_medicines
    FROM (
      SELECT id, brand_name, generic_name, clinic_id
      FROM public.medicines
      WHERE (v_clinic_id IS NULL OR clinic_id IS NULL OR clinic_id::text = v_clinic_id)
      LIMIT 2000
    ) t;
  EXCEPTION WHEN undefined_table OR undefined_column THEN
    v_medicines := '[]'::jsonb;
  END;

  -- 10. Medicine Batches
  BEGIN
    SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
    INTO v_medicine_batches
    FROM (
      SELECT id, medicine_id, available_quantity, purchase_price, selling_price, clinic_id, location_id
      FROM public.medicine_batches
      WHERE (v_clinic_id IS NULL OR clinic_id IS NULL OR clinic_id::text = v_clinic_id)
      LIMIT 3000
    ) t;
  EXCEPTION WHEN undefined_table OR undefined_column THEN
    v_medicine_batches := '[]'::jsonb;
  END;

  -- 11. Stock Movements (Dispensing fallback)
  BEGIN
    SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
    INTO v_stock_movements
    FROM (
      SELECT medicine_id, batch_id, movement_type, quantity, date
      FROM public.stock_movements
      WHERE movement_type = 'Dispensing'
        AND date >= v_six_months_start
      LIMIT 5000
    ) t;
  EXCEPTION WHEN undefined_table OR undefined_column THEN
    v_stock_movements := '[]'::jsonb;
  END;

  RETURN jsonb_build_object(
    'success', true,
    'avg_consultation_duration_mins', v_avg_duration,
    'branches', v_branches,
    'doctors', v_doctors,
    'appointments', v_appointments,
    'appointment_logs', v_appointment_logs,
    'whatsapp_requests', v_whatsapp_requests,
    'prescribed_medications', v_prescribed_meds,
    'inventory', v_inventory,
    'medicines', v_medicines,
    'medicine_batches', v_medicine_batches,
    'stock_movements', v_stock_movements
  );
END;
$func$;

GRANT EXECUTE ON FUNCTION public.get_full_analytics_dashboard(text, text, uuid, uuid)
  TO anon, authenticated, service_role;
