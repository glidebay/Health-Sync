-- ════════════════════════════════════════════════════════════════════════════
-- DOCTOR ONBOARDING FEES, WEEKLY SHIFTS, BUFFER TIME & HOLIDAY CALENDAR SETUP
-- Connects DoctorManagementSettings + DoctorScheduleHolidayManager to Supabase.
-- Safe to run multiple times (idempotent).
-- ════════════════════════════════════════════════════════════════════════════

-- 1. Ensure doctors.consultation_fee exists
ALTER TABLE public.doctors
  ADD COLUMN IF NOT EXISTS consultation_fee numeric DEFAULT 0;

-- 2. Ensure public.doctor_schedules exists (Weekly Shifts + Slot Duration + Buffer Time)
CREATE TABLE IF NOT EXISTS public.doctor_schedules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  doctor_id uuid NOT NULL REFERENCES public.doctors(id) ON DELETE CASCADE,
  day_of_week integer NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
  start_time time NOT NULL DEFAULT '09:00:00',
  end_time time NOT NULL DEFAULT '17:00:00',
  slot_duration_mins integer NOT NULL DEFAULT 15,
  buffer_mins integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  UNIQUE (doctor_id, day_of_week)
);

ALTER TABLE public.doctor_schedules
  ADD COLUMN IF NOT EXISTS slot_duration_mins integer DEFAULT 15,
  ADD COLUMN IF NOT EXISTS buffer_mins integer DEFAULT 0,
  ADD COLUMN IF NOT EXISTS is_active boolean DEFAULT true,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz DEFAULT now();

CREATE UNIQUE INDEX IF NOT EXISTS idx_doctor_schedules_doc_dow
  ON public.doctor_schedules (doctor_id, day_of_week);

-- 3. Ensure public.daily_schedules exists (Holidays + Date-Specific Quota Overrides)
CREATE TABLE IF NOT EXISTS public.daily_schedules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  doctor_id uuid NOT NULL REFERENCES public.doctors(id) ON DELETE CASCADE,
  date date NOT NULL,
  is_holiday boolean NOT NULL DEFAULT false,
  reason text,
  quota_override integer,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  UNIQUE (doctor_id, date)
);

ALTER TABLE public.daily_schedules
  ADD COLUMN IF NOT EXISTS is_holiday boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS reason text,
  ADD COLUMN IF NOT EXISTS quota_override integer,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz DEFAULT now();

CREATE UNIQUE INDEX IF NOT EXISTS idx_daily_schedules_doc_date
  ON public.daily_schedules (doctor_id, date);

-- 4. Helper + get_doctor_available_slots to respect buffer_mins + doctor_schedules + branch fallback
CREATE OR REPLACE FUNCTION public.get_branch_fallback_slot_duration(p_doctor_id uuid)
RETURNS integer
LANGUAGE plpgsql
STABLE
SET search_path = public
AS $$
DECLARE
  v_loc_id text;
  v_dur integer;
BEGIN
  SELECT d.location_id::text INTO v_loc_id
  FROM public.doctors d
  WHERE d.id = p_doctor_id
  LIMIT 1;

  IF v_loc_id IS NOT NULL THEN
    SELECT cl.slot_duration_mins INTO v_dur
    FROM public.clinic_locations cl
    WHERE cl.id::text = v_loc_id
    LIMIT 1;

    IF v_dur IS NULL THEN
      SELECT CASE WHEN value ~ '^\d+$' THEN value::int ELSE NULL END
      INTO v_dur
      FROM public.app_config
      WHERE key = 'slot_duration_mins::' || v_loc_id
      LIMIT 1;
    END IF;
  END IF;

  IF v_dur IS NULL THEN
    SELECT CASE WHEN value ~ '^\d+$' THEN value::int ELSE NULL END
    INTO v_dur
    FROM public.app_config
    WHERE key = 'slot_duration_mins'
    LIMIT 1;
  END IF;

  RETURN GREATEST(5, COALESCE(v_dur, 15));
END;
$$;

CREATE OR REPLACE FUNCTION public.get_doctor_available_slots(
  p_doctor_id uuid,
  p_date date
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
SET timezone = 'Asia/Kolkata'
AS $func$
DECLARE
  v_day_of_week int;
  v_shift RECORD;
  v_override RECORD;
  v_start_time time := '09:00:00'::time;
  v_end_time time := '19:00:00'::time;
  v_slot_duration int;
  v_buffer int := 0;
  v_quota int;
  v_booked_count int;
  v_shift_start_ts timestamptz;
  v_shift_end_ts timestamptz;
  v_slots jsonb := '[]'::jsonb;
  v_total_slots int := 0;
  v_available_count int := 0;
  v_has_custom_shift boolean := false;
  v_loc_id text;
  v_holidays_raw text;
  v_holidays jsonb := '[]'::jsonb;
  v_full_holiday_reason text;
BEGIN
  v_day_of_week := EXTRACT(DOW FROM p_date);

  -- Read doctor's branch & clinic_holidays JSON from app_config (handles both full-day & partial-day closures)
  SELECT location_id::text INTO v_loc_id
  FROM public.doctors
  WHERE id = p_doctor_id
  LIMIT 1;

  SELECT value INTO v_holidays_raw
  FROM public.app_config
  WHERE (v_loc_id IS NOT NULL AND key = 'clinic_holidays::' || v_loc_id)
     OR key = 'clinic_holidays'
  ORDER BY CASE WHEN v_loc_id IS NOT NULL AND key = 'clinic_holidays::' || v_loc_id THEN 0 ELSE 1 END
  LIMIT 1;

  IF v_holidays_raw IS NOT NULL AND btrim(v_holidays_raw) <> '' THEN
    BEGIN
      v_holidays := v_holidays_raw::jsonb;
      IF jsonb_typeof(v_holidays) <> 'array' THEN
        v_holidays := '[]'::jsonb;
      END IF;
    EXCEPTION WHEN OTHERS THEN
      v_holidays := '[]'::jsonb;
    END;
  END IF;

  SELECT h->>'name' INTO v_full_holiday_reason
  FROM jsonb_array_elements(v_holidays) AS h
  WHERE h->>'date' = p_date::text
    AND LOWER(COALESCE(h->>'type', '')) = 'full-day'
  LIMIT 1;

  IF FOUND THEN
    RETURN jsonb_build_object(
      'is_holiday', true,
      'reason', COALESCE(NULLIF(v_full_holiday_reason, ''), 'Doctor is on Leave / Clinic Holiday'),
      'slots', '[]'::jsonb,
      'available_count', 0
    );
  END IF;

  SELECT * INTO v_override
  FROM public.daily_schedules
  WHERE doctor_id = p_doctor_id AND date = p_date
  LIMIT 1;

  IF FOUND AND COALESCE(v_override.is_holiday, false) = true THEN
    RETURN jsonb_build_object(
      'is_holiday', true,
      'reason', COALESCE(v_override.reason, 'Doctor is on Leave / Clinic Holiday'),
      'slots', '[]'::jsonb,
      'available_count', 0
    );
  END IF;

  SELECT * INTO v_shift
  FROM public.doctor_schedules
  WHERE doctor_id = p_doctor_id AND day_of_week = v_day_of_week
  LIMIT 1;

  IF FOUND THEN
    v_has_custom_shift := true;
    IF COALESCE(v_shift.is_active, true) = false THEN
      RETURN jsonb_build_object(
        'is_holiday', true,
        'reason', 'Doctor is not scheduled on this day of the week.',
        'slots', '[]'::jsonb,
        'available_count', 0
      );
    END IF;
    v_start_time := COALESCE(v_shift.start_time, '09:00:00'::time);
    v_end_time := COALESCE(v_shift.end_time, '19:00:00'::time);
  END IF;

  -- Branch fallback (clinic_locations.slot_duration_mins -> app_config::loc -> global app_config -> 15),
  -- overridden by branch/day shift in doctor_schedules if present
  v_slot_duration := public.get_branch_fallback_slot_duration(p_doctor_id);

  IF v_has_custom_shift THEN
    v_slot_duration := GREATEST(5, COALESCE(v_shift.slot_duration_mins, v_slot_duration, 15));
    v_buffer := GREATEST(0, COALESCE(v_shift.buffer_mins, 0));
  ELSE
    v_slot_duration := GREATEST(5, COALESCE(v_slot_duration, 15));
    v_buffer := 0;
  END IF;

  IF v_override.quota_override IS NOT NULL AND v_override.quota_override > 0 THEN
    v_quota := v_override.quota_override;
  ELSE
    SELECT daily_quota INTO v_quota FROM public.doctors WHERE id = p_doctor_id;
    IF v_quota IS NULL THEN
      SELECT cl.daily_quota INTO v_quota
      FROM public.doctors d
      JOIN public.clinic_locations cl ON cl.id::text = d.location_id::text
      WHERE d.id = p_doctor_id
      LIMIT 1;
    END IF;
    v_quota := COALESCE(v_quota, 35);
  END IF;

  SELECT COUNT(*) INTO v_booked_count
  FROM public.appointments
  WHERE doctor_id = p_doctor_id
    AND (scheduled_time AT TIME ZONE 'Asia/Kolkata')::date = p_date
    AND status NOT IN ('Cancelled', 'Reallocated');

  v_shift_start_ts := (p_date::text || ' ' || v_start_time::text || ' Asia/Kolkata')::timestamptz;
  v_shift_end_ts := (p_date::text || ' ' || v_end_time::text || ' Asia/Kolkata')::timestamptz;

  -- Single set-based query: generates all slots, checks interval overlap & past status with zero loops
  WITH slot_series AS (
    SELECT
      gs AS slot_start,
      gs + make_interval(mins => v_slot_duration + v_buffer) AS slot_end
    FROM generate_series(
      v_shift_start_ts,
      v_shift_end_ts - make_interval(mins => v_slot_duration),
      make_interval(mins => v_slot_duration + v_buffer)
    ) AS gs
    WHERE NOT EXISTS (
      SELECT 1
      FROM jsonb_array_elements(v_holidays) AS h
      WHERE h->>'date' = p_date::text
        AND LOWER(COALESCE(h->>'type', '')) = 'partial-day'
        AND NULLIF(btrim(COALESCE(h->>'startTime', '')), '') IS NOT NULL
        AND NULLIF(btrim(COALESCE(h->>'endTime', '')), '') IS NOT NULL
        AND (gs AT TIME ZONE 'Asia/Kolkata')::time >= (h->>'startTime')::time
        AND (gs AT TIME ZONE 'Asia/Kolkata')::time < (h->>'endTime')::time
    )
  ),
  evaluated AS (
    SELECT
      s.slot_start,
      EXISTS (
        SELECT 1 FROM public.appointments a
        WHERE a.doctor_id = p_doctor_id
          AND a.scheduled_time >= s.slot_start
          AND a.scheduled_time < s.slot_end
          AND a.status NOT IN ('Cancelled', 'Reallocated')
      ) AS is_booked,
      (s.slot_start <= now()) AS is_past
    FROM slot_series s
  )
  SELECT
    COALESCE(
      jsonb_agg(
        jsonb_build_object(
          'time_str', to_char(e.slot_start AT TIME ZONE 'Asia/Kolkata', 'hh12:mi AM'),
          'scheduled_time', to_char(e.slot_start AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD"T"HH24:MI:SS"+05:30"'),
          'duration_mins', v_slot_duration,
          'buffer_mins', v_buffer,
          'is_booked', e.is_booked,
          'is_available', (NOT e.is_booked AND NOT e.is_past AND v_booked_count < v_quota),
          'is_past', e.is_past
        )
        ORDER BY e.slot_start
      ),
      '[]'::jsonb
    ),
    COUNT(*)::int,
    COUNT(*) FILTER (WHERE NOT e.is_booked AND NOT e.is_past AND v_booked_count < v_quota)::int
  INTO v_slots, v_total_slots, v_available_count
  FROM evaluated e;

  RETURN jsonb_build_object(
    'is_holiday', false,
    'is_custom_schedule', v_has_custom_shift,
    'doctor_id', p_doctor_id,
    'date', p_date,
    'daily_quota', v_quota,
    'booked_count', v_booked_count,
    'available_count', v_available_count,
    'total_slots', v_total_slots,
    'slots', v_slots
  );
END;
$func$;

-- 5. Permissions
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.doctor_schedules TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.daily_schedules TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_doctor_available_slots(uuid, date) TO anon, authenticated, service_role;

DO $$
DECLARE
  t text;
  tables text[] := ARRAY['doctor_schedules', 'daily_schedules'];
BEGIN
  FOREACH t IN ARRAY tables LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_policies
      WHERE schemaname = 'public' AND tablename = t AND policyname = 'Allow schedule management'
    ) THEN
      EXECUTE format(
        'CREATE POLICY "Allow schedule management" ON public.%I FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);',
        t
      );
    END IF;
  END LOOP;
END $$;

NOTIFY pgrst, 'reload schema';
