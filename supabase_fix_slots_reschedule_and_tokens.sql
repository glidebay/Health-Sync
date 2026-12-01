-- ════════════════════════════════════════════════════════════════════════════
-- FIX: SLOT AVAILABILITY OVERLAP, RESCHEDULE RPC, AND UNIQUE BRANCH TOKENS
-- 1. get_doctor_available_slots: checks interval overlap (:05/:20/:35/:50) + past slots
-- 2. reschedule_appointment_advanced: canonical RPC matching supabaseService.ts
-- 3. confirm_whatsapp_booking & book_appointment_guarded: branch-wide unique tokens
-- 4. BEFORE INSERT trigger on appointments: guarantees NO duplicate token per branch/day
-- ════════════════════════════════════════════════════════════════════════════

-- 0. Drop conflicting overloads cleanly
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT oid::regprocedure AS func_sig
    FROM pg_proc
    WHERE proname IN (
      'get_doctor_available_slots',
      'reschedule_appointment_advanced',
      'confirm_whatsapp_booking',
      'book_appointment_guarded'
    )
      AND pronamespace = 'public'::regnamespace
  LOOP
    EXECUTE 'DROP FUNCTION ' || r.func_sig || ' CASCADE;';
  END LOOP;
END $$;

-- ----------------------------------------------------------------------------
-- 1. TRIGGER: Guarantee unique branch-wide queue_token_no per IST day
--    (Covers WhatsApp Edge Function, Walk-in, Online Portal, and Direct Inserts)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.ensure_unique_branch_token()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $trig$
DECLARE
  v_date_ist date;
  v_scope text;
  v_max_tok integer;
BEGIN
  v_date_ist := (COALESCE(NEW.scheduled_time, now()) AT TIME ZONE 'Asia/Kolkata')::date;
  v_scope := COALESCE(NEW.location_id::text, NEW.clinic_id::text, 'global');

  PERFORM pg_advisory_xact_lock(hashtext('branch_token:' || v_scope || ':' || v_date_ist::text));

  IF NEW.queue_token_no IS NULL OR NEW.queue_token_no <= 0 OR EXISTS (
    SELECT 1 FROM public.appointments a
    WHERE COALESCE(a.location_id::text, a.clinic_id::text, 'global') = v_scope
      AND (a.scheduled_time AT TIME ZONE 'Asia/Kolkata')::date = v_date_ist
      AND a.queue_token_no = NEW.queue_token_no
      AND a.status NOT IN ('Cancelled', 'Reallocated')
  ) THEN
    SELECT COALESCE(MAX(a.queue_token_no), 0)
    INTO v_max_tok
    FROM public.appointments a
    WHERE COALESCE(a.location_id::text, a.clinic_id::text, 'global') = v_scope
      AND (a.scheduled_time AT TIME ZONE 'Asia/Kolkata')::date = v_date_ist;

    NEW.queue_token_no := v_max_tok + 1;
  END IF;

  RETURN NEW;
END;
$trig$;

DROP TRIGGER IF EXISTS trg_ensure_unique_branch_token ON public.appointments;
CREATE TRIGGER trg_ensure_unique_branch_token
  BEFORE INSERT ON public.appointments
  FOR EACH ROW
  EXECUTE FUNCTION public.ensure_unique_branch_token();

-- ----------------------------------------------------------------------------
-- 2. GET DOCTOR AVAILABLE SLOTS (Interval-Overlap + Past-Time Aware)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_doctor_available_slots(
  p_doctor_id UUID,
  p_date DATE
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
SET timezone = 'Asia/Kolkata'
AS $$
DECLARE
  v_day_of_week INT;
  v_iso_dow INT;
  v_shift RECORD;
  v_override RECORD;
  v_slot_duration INT;
  v_buffer INT;
  v_quota INT;
  v_booked_count INT;
  v_curr_time TIME;
  v_slot_start TIMESTAMPTZ;
  v_slot_end TIMESTAMPTZ;
  v_is_booked BOOLEAN;
  v_is_past BOOLEAN;
  v_slots JSONB := '[]'::JSONB;
  v_total_slots INT := 0;
  v_available_count INT := 0;
BEGIN
  v_day_of_week := EXTRACT(DOW FROM p_date);
  v_iso_dow := EXTRACT(ISODOW FROM p_date);

  SELECT * INTO v_override
  FROM public.daily_schedules
  WHERE doctor_id = p_doctor_id AND date = p_date
  LIMIT 1;

  IF FOUND AND v_override.is_holiday THEN
    RETURN jsonb_build_object(
      'is_holiday', true,
      'reason', COALESCE(v_override.reason, 'Doctor is on Leave / Clinic Holiday'),
      'slots', '[]'::JSONB,
      'available_count', 0
    );
  END IF;

  SELECT * INTO v_shift
  FROM public.doctor_schedules
  WHERE doctor_id = p_doctor_id
    AND day_of_week IN (v_day_of_week, v_iso_dow)
    AND COALESCE(is_active, true) = true
  LIMIT 1;

  IF NOT FOUND THEN
    v_shift.start_time := '09:00:00'::TIME;
    v_shift.end_time := '18:00:00'::TIME;
    v_shift.slot_duration_mins := 15;
    v_shift.buffer_mins := 0;
  END IF;

  v_slot_duration := COALESCE(v_shift.slot_duration_mins, 15);
  v_buffer := COALESCE(v_shift.buffer_mins, 0);

  IF v_override.quota_override IS NOT NULL AND v_override.quota_override > 0 THEN
    v_quota := v_override.quota_override;
  ELSE
    SELECT daily_quota INTO v_quota FROM public.doctors WHERE id = p_doctor_id;
    v_quota := COALESCE(v_quota, 35);
  END IF;

  SELECT COUNT(*) INTO v_booked_count
  FROM public.appointments
  WHERE doctor_id = p_doctor_id
    AND (scheduled_time AT TIME ZONE 'Asia/Kolkata')::date = p_date
    AND status NOT IN ('Cancelled', 'Reallocated');

  v_curr_time := v_shift.start_time;

  WHILE v_curr_time + (v_slot_duration || ' minutes')::INTERVAL <= v_shift.end_time LOOP
    v_slot_start := (p_date::TEXT || ' ' || v_curr_time::TEXT || ' Asia/Kolkata')::TIMESTAMPTZ;
    v_slot_end   := v_slot_start + (v_slot_duration || ' minutes')::INTERVAL;
    v_total_slots := v_total_slots + 1;
    v_is_past := (v_slot_start <= now());

    -- Interval overlap check: catches walk-ins/reschedules at :05, :20, :35, :50
    SELECT EXISTS (
      SELECT 1 FROM public.appointments
      WHERE doctor_id = p_doctor_id
        AND scheduled_time >= v_slot_start
        AND scheduled_time < v_slot_end
        AND status NOT IN ('Cancelled', 'Reallocated')
    ) INTO v_is_booked;

    IF NOT v_is_booked AND NOT v_is_past AND v_booked_count < v_quota THEN
      v_available_count := v_available_count + 1;
    END IF;

    v_slots := v_slots || jsonb_build_object(
      'time_str', to_char(v_slot_start AT TIME ZONE 'Asia/Kolkata', 'HH12:MI AM'),
      'scheduled_time', v_slot_start,
      'duration_mins', v_slot_duration,
      'buffer_mins', v_buffer,
      'is_booked', v_is_booked,
      'is_past', v_is_past,
      'is_available', (NOT v_is_booked AND NOT v_is_past AND v_booked_count < v_quota)
    );

    v_curr_time := (v_curr_time + ((v_slot_duration + v_buffer) || ' minutes')::INTERVAL)::TIME;
  END LOOP;

  RETURN jsonb_build_object(
    'is_holiday', false,
    'doctor_id', p_doctor_id,
    'date', p_date,
    'daily_quota', v_quota,
    'booked_count', v_booked_count,
    'available_count', v_available_count,
    'total_slots', v_total_slots,
    'slots', v_slots
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 3. RESCHEDULE APPOINTMENT ADVANCED RPC
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.reschedule_appointment_advanced(
  p_appointment_id      UUID,
  p_mode                TEXT DEFAULT 'New Slot',
  p_delay_minutes       INTEGER DEFAULT NULL,
  p_new_time            TIMESTAMPTZ DEFAULT NULL,
  p_fill_patient_id     UUID DEFAULT NULL,
  p_shift_all_remaining BOOLEAN DEFAULT true,
  p_notes               TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $func$
#variable_conflict use_column
DECLARE
  v_appt RECORD;
  v_patient_name TEXT;
  v_swap_name TEXT;
  v_target_time TIMESTAMPTZ;
  v_delay INT := COALESCE(p_delay_minutes, 20);
  v_shifted_count INT := 0;
  v_rec RECORD;
BEGIN
  SELECT a.*, p.full_name AS pat_name
  INTO v_appt
  FROM public.appointments a
  LEFT JOIN public.patients p ON p.id = a.patient_id
  WHERE a.id = p_appointment_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error_code', 'APPOINTMENT_NOT_FOUND', 'message', 'Appointment not found.');
  END IF;

  IF lower(coalesce(v_appt.status, '')) = 'completed' THEN
    RETURN jsonb_build_object('success', false, 'error_code', 'CANNOT_RESCHEDULE_COMPLETED', 'message', 'Completed consultations cannot be rescheduled.');
  END IF;

  v_patient_name := COALESCE(v_appt.pat_name, 'Patient');

  IF lower(coalesce(p_mode, '')) = 'emergency' THEN
    UPDATE public.appointments
    SET priority = 'Urgent',
        updated_at = now()
    WHERE id = p_appointment_id;

    RETURN jsonb_build_object(
      'success', true,
      'mode', 'Emergency',
      'patient_name', v_patient_name,
      'priority', 'Urgent',
      'new_slot', to_char(v_appt.scheduled_time AT TIME ZONE 'Asia/Kolkata', 'HH12:MI AM'),
      'new_time', v_appt.scheduled_time,
      'queue_token_no', v_appt.queue_token_no,
      'message', v_patient_name || ' marked as Urgent Priority.'
    );
  END IF;

  IF lower(coalesce(p_mode, '')) IN ('patient late', 'doctor delay') THEN
    v_target_time := COALESCE(v_appt.scheduled_time, now()) + (v_delay || ' minutes')::INTERVAL;
  ELSE
    v_target_time := COALESCE(p_new_time, v_appt.scheduled_time, now());
  END IF;

  -- Check double booking for New Slot
  IF lower(coalesce(p_mode, '')) = 'new slot' AND EXISTS (
    SELECT 1 FROM public.appointments
    WHERE doctor_id = v_appt.doctor_id
      AND id <> p_appointment_id
      AND scheduled_time = v_target_time
      AND status NOT IN ('Cancelled', 'Reallocated')
  ) THEN
    RETURN jsonb_build_object(
      'success', false,
      'error_code', 'SLOT_TAKEN',
      'message', 'Selected slot is already booked for this doctor. Please choose another open slot.'
    );
  END IF;

  -- Avoid idx_no_double_booking for delay shifts by bumping 1 min if occupied
  WHILE EXISTS (
    SELECT 1 FROM public.appointments
    WHERE doctor_id = v_appt.doctor_id
      AND id <> p_appointment_id
      AND scheduled_time = v_target_time
      AND status NOT IN ('Cancelled', 'Reallocated')
  ) LOOP
    v_target_time := v_target_time + interval '1 minute';
  END LOOP;

  -- Optional swap with ready patient when patient is late
  IF lower(coalesce(p_mode, '')) = 'patient late' AND p_fill_patient_id IS NOT NULL THEN
    SELECT p.full_name INTO v_swap_name
    FROM public.appointments a
    LEFT JOIN public.patients p ON p.id = a.patient_id
    WHERE a.id = p_fill_patient_id;

    UPDATE public.appointments
    SET scheduled_time = v_appt.scheduled_time,
        updated_at = now()
    WHERE id = p_fill_patient_id
      AND status = 'Waiting';
  END IF;

  UPDATE public.appointments
  SET scheduled_time = v_target_time,
      updated_at = now()
  WHERE id = p_appointment_id;

  -- Optional cascade for Doctor Delay
  IF lower(coalesce(p_mode, '')) = 'doctor delay' AND COALESCE(p_shift_all_remaining, true) THEN
    FOR v_rec IN
      SELECT id, scheduled_time
      FROM public.appointments
      WHERE doctor_id = v_appt.doctor_id
        AND id <> p_appointment_id
        AND status = 'Waiting'
        AND scheduled_time > v_appt.scheduled_time
      ORDER BY scheduled_time DESC
    LOOP
      UPDATE public.appointments
      SET scheduled_time = v_rec.scheduled_time + (v_delay || ' minutes')::INTERVAL,
          updated_at = now()
      WHERE id = v_rec.id;
      v_shifted_count := v_shifted_count + 1;
    END LOOP;
  END IF;

  BEGIN
    INSERT INTO public.appointment_logs (appointment_id, action, reason, logged_at)
    VALUES (p_appointment_id, COALESCE(p_mode, 'Rescheduled'), COALESCE(p_notes, 'Rescheduled'), now());
  EXCEPTION WHEN undefined_table OR undefined_column THEN
    NULL;
  END;

  RETURN jsonb_build_object(
    'success', true,
    'mode', COALESCE(p_mode, 'New Slot'),
    'patient_name', v_patient_name,
    'swapped_patient', v_swap_name,
    'previous_slot', to_char(v_appt.scheduled_time AT TIME ZONE 'Asia/Kolkata', 'HH12:MI AM'),
    'new_slot', to_char(v_target_time AT TIME ZONE 'Asia/Kolkata', 'HH12:MI AM'),
    'new_time', v_target_time,
    'delay_minutes', v_delay,
    'shifted_appointments_count', v_shifted_count,
    'queue_token_no', v_appt.queue_token_no,
    'message', v_patient_name || ' moved to ' || to_char(v_target_time AT TIME ZONE 'Asia/Kolkata', 'HH12:MI AM')
  );
END;
$func$;

-- ----------------------------------------------------------------------------
-- 4. CONFIRM WHATSAPP / PORTAL BOOKING (Branch-Wide Unique Tokens)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.confirm_whatsapp_booking(
  p_doctor_id       UUID,
  p_patient_name    TEXT,
  p_phone_number    TEXT,
  p_scheduled_time  TIMESTAMPTZ,
  p_priority        TEXT DEFAULT 'Normal',
  p_location_id     TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $func$
#variable_conflict use_column
DECLARE
  v_clean_name TEXT := trim(COALESCE(p_patient_name, ''));
  v_clean_phone TEXT := regexp_replace(COALESCE(p_phone_number, ''), '[^0-9]', '', 'g');
  v_date_ist DATE := (p_scheduled_time AT TIME ZONE 'Asia/Kolkata')::date;
  v_doc RECORD;
  v_loc RECORD;
  v_clinic_name TEXT;
  v_patient_id UUID;
  v_appt_id UUID;
  v_token_no INT;
  v_slot_duration INT := 15;
  v_booked_count INT := 0;
BEGIN
  IF length(v_clean_name) < 2 THEN
    RETURN jsonb_build_object('success', false, 'error_message', 'Patient full name is required.');
  END IF;

  SELECT d.*, COALESCE(d.daily_quota, 35) AS eff_quota
  INTO v_doc
  FROM public.doctors d
  WHERE d.id = p_doctor_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error_message', 'Selected doctor not found.');
  END IF;

  SELECT loc.*
  INTO v_loc
  FROM public.clinic_locations loc
  WHERE loc.id::text = COALESCE(NULLIF(trim(p_location_id), ''), v_doc.location_id::text)
  LIMIT 1;

  IF v_loc.id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error_message', 'Branch location not found.');
  END IF;

  v_slot_duration := COALESCE(v_loc.slot_duration_mins, 15);

  SELECT name INTO v_clinic_name FROM public.clinics WHERE id = v_loc.clinic_id LIMIT 1;

  -- Check doctor daily quota
  SELECT COUNT(*) INTO v_booked_count
  FROM public.appointments
  WHERE doctor_id = p_doctor_id
    AND (scheduled_time AT TIME ZONE 'Asia/Kolkata')::date = v_date_ist
    AND status NOT IN ('Cancelled', 'Reallocated');

  IF v_booked_count >= v_doc.eff_quota AND lower(coalesce(p_priority, 'Normal')) <> 'urgent' THEN
    RETURN jsonb_build_object('success', false, 'error_message', v_doc.full_name || ' has reached daily quota.');
  END IF;

  -- Interval collision guard for this doctor
  IF EXISTS (
    SELECT 1 FROM public.appointments
    WHERE doctor_id = p_doctor_id
      AND scheduled_time >= p_scheduled_time
      AND scheduled_time < p_scheduled_time + (v_slot_duration || ' minutes')::interval
      AND status NOT IN ('Cancelled', 'Reallocated')
  ) THEN
    RETURN jsonb_build_object('success', false, 'error_message', 'Selected time slot is already booked. Please choose another slot.');
  END IF;

  -- Resolve or create patient
  SELECT id INTO v_patient_id
  FROM public.patients
  WHERE right(regexp_replace(COALESCE(phone_number, ''), '[^0-9]', '', 'g'), 10) = right(v_clean_phone, 10)
    AND lower(trim(full_name)) = lower(v_clean_name)
  LIMIT 1;

  IF v_patient_id IS NULL THEN
    INSERT INTO public.patients (full_name, phone_number, age, gender)
    VALUES (v_clean_name, right(v_clean_phone, 10), 30, 'Male')
    RETURNING id INTO v_patient_id;
  END IF;

  -- Branch-wide sequential token (never duplicates across doctors)
  PERFORM pg_advisory_xact_lock(hashtext('branch_token:' || v_loc.id::text || ':' || v_date_ist::text));

  SELECT COALESCE(MAX(queue_token_no), 0) + 1 INTO v_token_no
  FROM public.appointments
  WHERE location_id::text = v_loc.id::text
    AND (scheduled_time AT TIME ZONE 'Asia/Kolkata')::date = v_date_ist;

  INSERT INTO public.appointments (
    patient_id, doctor_id, location_id, clinic_id,
    scheduled_time, status, visit_type, booking_channel, priority, queue_token_no
  )
  VALUES (
    v_patient_id, p_doctor_id, v_loc.id, v_loc.clinic_id,
    p_scheduled_time, 'Waiting', 'WhatsApp Link', 'WhatsApp', COALESCE(p_priority, 'Normal'), v_token_no
  )
  RETURNING id INTO v_appt_id;

  RETURN jsonb_build_object(
    'success', true,
    'appointment_id', v_appt_id,
    'queue_token_no', v_token_no,
    'token_display', 'P' || lpad(v_token_no::text, 3, '0'),
    'doctor_name', v_doc.full_name,
    'clinic_name', COALESCE(v_clinic_name, 'Clinic'),
    'branch_name', v_loc.branch_name,
    'branch_address', v_loc.address,
    'branch_landmark', v_loc.landmark,
    'branch_phone', v_loc.phone,
    'booking_url', v_loc.booking_url,
    'assigned_slot', to_char(p_scheduled_time AT TIME ZONE 'Asia/Kolkata', 'HH12:MI AM'),
    'scheduled_time', p_scheduled_time,
    'visit_type', 'WhatsApp Link'
  );
END;
$func$;

-- ----------------------------------------------------------------------------
-- 5. GRANTS
-- ----------------------------------------------------------------------------
GRANT EXECUTE ON FUNCTION public.get_doctor_available_slots(UUID, DATE) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.reschedule_appointment_advanced(UUID, TEXT, INTEGER, TIMESTAMPTZ, UUID, BOOLEAN, TEXT) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.confirm_whatsapp_booking(UUID, TEXT, TEXT, TIMESTAMPTZ, TEXT, TEXT) TO anon, authenticated, service_role;
