-- ============================================================================
-- ATOMIC CONSULTATION SIGN-OFF & PHARMACY STOCK DEDUCTION TRANSACTION
-- Enforces Settings -> Pharmacy Safeguards -> auto_deduct_inventory::<location_id>
-- inside PostgreSQL so prescriptions, appointment completion, and FEFO/inventory
-- stock deduction succeed or roll back together in one atomic transaction.
-- Safe to run multiple times (idempotent).
-- ============================================================================

CREATE OR REPLACE FUNCTION public.complete_consultation_transaction(
  p_appointment_id uuid,
  p_clinical_notes text DEFAULT NULL,
  p_diagnosis text DEFAULT NULL,
  p_next_visit_date date DEFAULT NULL,
  p_prescriptions jsonb DEFAULT '[]'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
SET timezone = 'Asia/Kolkata'
AS $$
DECLARE
  v_appt record;
  v_loc_id text;
  v_auto_deduct boolean := true;
  v_duration_mins integer;
  v_med jsonb;
  v_rx_row record;
  v_qty integer;
  v_remaining integer;
  v_take integer;
  v_batch record;
  v_deducted_count integer := 0;
  v_med_id uuid;
  v_inv_id uuid;
BEGIN
  -- 1. Lock appointment row to prevent duplicate sign-off / double stock deduction
  SELECT
    a.id, a.doctor_id, a.clinic_id, a.location_id::text AS location_id,
    a.scheduled_time, a.started_at, a.status, a.clinical_notes
  INTO v_appt
  FROM public.appointments a
  WHERE a.id = p_appointment_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error_code', 'NOT_FOUND', 'message', 'Appointment not found.');
  END IF;

  IF LOWER(COALESCE(v_appt.status, '')) = 'completed' THEN
    RETURN jsonb_build_object('success', false, 'error_code', 'ALREADY_COMPLETED', 'message', 'Appointment already completed.');
  END IF;

  v_loc_id := v_appt.location_id;
  v_duration_mins := GREATEST(
    1,
    ROUND(EXTRACT(EPOCH FROM (now() - COALESCE(v_appt.started_at, now() - interval '5 minutes'))) / 60.0)::integer
  );

  -- 2. Read branch-scoped auto_deduct_inventory (default true)
  SELECT COALESCE(
    (SELECT LOWER(value) = 'true' FROM public.app_config WHERE v_loc_id IS NOT NULL AND key = 'auto_deduct_inventory::' || v_loc_id LIMIT 1),
    (SELECT LOWER(value) = 'true' FROM public.app_config WHERE key = 'auto_deduct_inventory' LIMIT 1),
    true
  ) INTO v_auto_deduct;

  -- 3. Insert prescribed medications if passed in p_prescriptions
  IF p_prescriptions IS NOT NULL AND jsonb_typeof(p_prescriptions) = 'array' AND jsonb_array_length(p_prescriptions) > 0 THEN
    FOR v_med IN SELECT * FROM jsonb_array_elements(p_prescriptions) LOOP
      v_qty := GREATEST(0, COALESCE((v_med->>'dispensed_quantity')::integer, (v_med->>'quantity')::integer, 0));
      v_inv_id := CASE
        WHEN COALESCE(v_med->>'inventory_id', '') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        THEN (v_med->>'inventory_id')::uuid ELSE NULL
      END;

      INSERT INTO public.prescribed_medications (
        appointment_id, inventory_id, medicine_name, dosage, frequency, duration, instructions, dispensed_quantity
      )
      VALUES (
        p_appointment_id,
        v_inv_id,
        COALESCE(NULLIF(v_med->>'medicine_name', ''), NULLIF(v_med->>'brand_name', ''), 'Medicine'),
        v_med->>'dosage',
        v_med->>'frequency',
        v_med->>'duration',
        v_med->>'instructions',
        v_qty
      );
    END LOOP;
  END IF;

  -- 4. Deduct inventory / FEFO batches ONLY when auto_deduct_inventory is true
  IF v_auto_deduct THEN
    FOR v_rx_row IN
      SELECT
        pm.inventory_id,
        pm.medicine_name,
        SUM(COALESCE(pm.dispensed_quantity, 0))::integer AS total_qty
      FROM public.prescribed_medications pm
      WHERE pm.appointment_id = p_appointment_id
        AND COALESCE(pm.dispensed_quantity, 0) > 0
      GROUP BY pm.inventory_id, pm.medicine_name
    LOOP
      v_remaining := v_rx_row.total_qty;

      -- 4a. FEFO deduction from medicine_batches if matching medicine exists
      IF to_regclass('public.medicine_batches') IS NOT NULL AND to_regclass('public.medicines') IS NOT NULL THEN
        SELECT m.id INTO v_med_id
        FROM public.medicines m
        WHERE m.id = v_rx_row.inventory_id
           OR LOWER(TRIM(COALESCE(m.brand_name, ''))) = LOWER(TRIM(COALESCE(v_rx_row.medicine_name, '')))
        LIMIT 1;

        IF v_med_id IS NOT NULL THEN
          FOR v_batch IN
            SELECT id, available_quantity
            FROM public.medicine_batches
            WHERE medicine_id = v_med_id
              AND available_quantity > 0
              AND (v_loc_id IS NULL OR location_id IS NULL OR location_id::text = v_loc_id)
            ORDER BY expiry_date ASC NULLS LAST, created_at ASC
            FOR UPDATE
          LOOP
            EXIT WHEN v_remaining <= 0;
            v_take := LEAST(v_remaining, v_batch.available_quantity);

            UPDATE public.medicine_batches
            SET available_quantity = available_quantity - v_take
            WHERE id = v_batch.id;

            v_remaining := v_remaining - v_take;
            v_deducted_count := v_deducted_count + v_take;
          END LOOP;
        END IF;
      END IF;

      -- 4b. Legacy inventory table deduction (for inventory_id rows not covered by batches)
      IF v_remaining > 0 AND v_rx_row.inventory_id IS NOT NULL AND to_regclass('public.inventory') IS NOT NULL THEN
        UPDATE public.inventory
        SET stock_quantity = GREATEST(0, COALESCE(stock_quantity, 0) - v_remaining),
            last_updated = now()
        WHERE id = v_rx_row.inventory_id;

        IF FOUND THEN
          v_deducted_count := v_deducted_count + v_remaining;
        END IF;
      END IF;
    END LOOP;
  END IF;

  -- 5. Mark appointment Completed (fires trg_notify_appointment_whatsapp_changes for next-turn alert)
  UPDATE public.appointments
  SET status = 'Completed',
      completed_at = now(),
      consultation_duration_mins = v_duration_mins,
      clinical_notes = COALESCE(p_clinical_notes, clinical_notes),
      diagnosis = COALESCE(p_diagnosis, diagnosis),
      next_visit_date = COALESCE(p_next_visit_date, next_visit_date),
      updated_at = now()
  WHERE id = p_appointment_id;

  IF to_regclass('public.appointment_logs') IS NOT NULL THEN
    INSERT INTO public.appointment_logs (appointment_id, action, reason, performed_by)
    VALUES (
      p_appointment_id,
      'Completed',
      format(
        'Completed in %s mins. %s',
        v_duration_mins,
        CASE WHEN v_auto_deduct THEN 'Pharmacy stock auto-deducted.' ELSE 'Auto-deduct disabled for branch.' END
      ),
      'Doctor'
    );
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'appointment_id', p_appointment_id,
    'auto_deduct_inventory', v_auto_deduct,
    'deducted_units', v_deducted_count,
    'duration_mins', v_duration_mins
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.complete_consultation_transaction(uuid, text, text, date, jsonb) TO anon, authenticated, service_role;

NOTIFY pgrst, 'reload schema';
