-- ============================================================================
-- SLOT-POSITION TOKENS (1..daily_quota) + EMERGENCY OVERRIDE & AUTO QUEUE SHIFT
-- 1. Normal bookings (Online, WhatsApp, Walk-in) get exact slot-position token
--    based on doctor_schedules (start_time, slot_duration_mins + buffer_mins),
--    so 11:00 AM always gets a lower token than 2:00 PM.
-- 2. Emergency (priority = 'Urgent') bypasses daily_quota, gets position
--    daily_quota + 1, +2..., appears at top of queue, and automatically shifts
--    subsequent waiting Normal patients' scheduled_time forward by 1 slot.
-- Safe to run multiple times (idempotent).
-- ============================================================================

-- 0. Branch-first fallback helper (clinic_locations -> app_config::loc -> app_config -> 15)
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

CREATE OR REPLACE FUNCTION public.get_effective_doctor_quota(
  p_doctor_id uuid,
  p_date date DEFAULT ((now() AT TIME ZONE 'Asia/Kolkata')::date)
)
RETURNS integer
LANGUAGE plpgsql
STABLE
SET search_path = public
AS $$
DECLARE
  v_quota integer;
  v_loc_id text;
BEGIN
  SELECT quota_override INTO v_quota
  FROM public.daily_schedules
  WHERE doctor_id = p_doctor_id AND date = p_date AND quota_override IS NOT NULL AND quota_override > 0
  LIMIT 1;

  IF v_quota IS NOT NULL THEN
    RETURN GREATEST(1, v_quota);
  END IF;

  SELECT daily_quota, location_id::text INTO v_quota, v_loc_id
  FROM public.doctors
  WHERE id = p_doctor_id
  LIMIT 1;

  IF v_quota IS NULL AND v_loc_id IS NOT NULL THEN
    SELECT daily_quota INTO v_quota
    FROM public.clinic_locations
    WHERE id::text = v_loc_id
    LIMIT 1;
  END IF;

  RETURN GREATEST(1, COALESCE(v_quota, 30));
END;
$$;

-- 1. Slot-Position Token Calculator (per doctor + IST date)
CREATE OR REPLACE FUNCTION public.calculate_fixed_slot_token(
  p_scheduled_time timestamptz,
  p_doctor_id uuid DEFAULT NULL
)
RETURNS integer
LANGUAGE plpgsql
STABLE
SET search_path = public
SET timezone = 'Asia/Kolkata'
AS $$
DECLARE
  v_doc_id uuid;
  v_appt_date date;
  v_dow integer;
  v_start_time time := time '09:00:00';
  v_slot_duration integer := 15;
  v_buffer integer := 0;
  v_step_mins integer := 15;
  v_mins_from_start integer;
  v_token integer;
BEGIN
  v_doc_id := COALESCE(p_doctor_id, get_primary_doctor_id());
  v_appt_date := (COALESCE(p_scheduled_time, now()) AT TIME ZONE 'Asia/Kolkata')::date;
  v_dow := EXTRACT(DOW FROM v_appt_date)::integer;

  SELECT
    COALESCE(start_time, time '09:00:00'),
    slot_duration_mins,
    COALESCE(buffer_mins, 0)
  INTO v_start_time, v_slot_duration, v_buffer
  FROM public.doctor_schedules
  WHERE doctor_id = v_doc_id
    AND day_of_week = v_dow
  LIMIT 1;

  IF v_slot_duration IS NULL THEN
    v_slot_duration := public.get_branch_fallback_slot_duration(v_doc_id);
  END IF;

  v_start_time := COALESCE(v_start_time, time '09:00:00');
  v_slot_duration := GREATEST(5, COALESCE(v_slot_duration, 15));
  v_buffer := GREATEST(0, COALESCE(v_buffer, 0));
  v_step_mins := v_slot_duration + v_buffer;

  v_mins_from_start := ROUND(
    EXTRACT(EPOCH FROM (((COALESCE(p_scheduled_time, now()) AT TIME ZONE 'Asia/Kolkata')::time) - v_start_time)) / 60.0
  )::integer;

  IF v_mins_from_start < 0 THEN
    v_token := 1;
  ELSE
    v_token := (v_mins_from_start / v_step_mins) + 1;
  END IF;

  RETURN GREATEST(1, v_token);
END;
$$;

-- 2. Canonical BEFORE INSERT Trigger: Assigns Slot-Position Token (Normal)
--    or Quota+1 Token (Urgent Emergency Override), scoped per Doctor + IST Date
CREATE OR REPLACE FUNCTION public.ensure_unique_branch_token()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $trig$
DECLARE
  v_date_ist date;
  v_daily_quota integer := 30;
  v_max_tok integer := 0;
  v_pos_tok integer;
BEGIN
  v_date_ist := (COALESCE(NEW.scheduled_time, now()) AT TIME ZONE 'Asia/Kolkata')::date;

  PERFORM pg_advisory_xact_lock(
    hashtext('doc_token:' || COALESCE(NEW.doctor_id::text, 'global') || ':' || v_date_ist::text)
  );

  v_daily_quota := public.get_effective_doctor_quota(NEW.doctor_id, v_date_ist);

  IF LOWER(COALESCE(NEW.priority, 'Normal')) = 'urgent' THEN
    SELECT COALESCE(MAX(a.queue_token_no), 0) INTO v_max_tok
    FROM public.appointments a
    WHERE a.doctor_id = NEW.doctor_id
      AND (a.scheduled_time AT TIME ZONE 'Asia/Kolkata')::date = v_date_ist
      AND a.status NOT IN ('Cancelled', 'Reallocated');

    NEW.queue_token_no := GREATEST(v_daily_quota, v_max_tok) + 1;
  ELSE
    v_pos_tok := public.calculate_fixed_slot_token(COALESCE(NEW.scheduled_time, now()), NEW.doctor_id);

    -- If that exact doctor+day+token is already active (e.g. walk-in at same slot), take next free
    IF EXISTS (
      SELECT 1 FROM public.appointments a
      WHERE a.doctor_id = NEW.doctor_id
        AND (a.scheduled_time AT TIME ZONE 'Asia/Kolkata')::date = v_date_ist
        AND a.queue_token_no = v_pos_tok
        AND a.status NOT IN ('Cancelled', 'Reallocated')
    ) THEN
      SELECT COALESCE(MAX(a.queue_token_no), v_pos_tok) + 1 INTO v_pos_tok
      FROM public.appointments a
      WHERE a.doctor_id = NEW.doctor_id
        AND (a.scheduled_time AT TIME ZONE 'Asia/Kolkata')::date = v_date_ist
        AND a.queue_token_no < v_daily_quota + 1
        AND a.status NOT IN ('Cancelled', 'Reallocated');
    END IF;

    NEW.queue_token_no := v_pos_tok;
  END IF;

  RETURN NEW;
END;
$trig$;

DROP TRIGGER IF EXISTS trg_ensure_unique_branch_token ON public.appointments;
CREATE TRIGGER trg_ensure_unique_branch_token
  BEFORE INSERT ON public.appointments
  FOR EACH ROW
  EXECUTE FUNCTION public.ensure_unique_branch_token();

-- 3. Auto-Shift Subsequent Waiting Queue When an Emergency (Urgent) Is Inserted
CREATE OR REPLACE FUNCTION public.shift_queue_on_emergency_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
SET timezone = 'Asia/Kolkata'
AS $emerg$
DECLARE
  v_date_ist date;
  v_dow integer;
  v_slot_duration integer := 15;
  v_buffer integer := 0;
  v_step_mins integer := 15;
BEGIN
  IF pg_trigger_depth() > 1 THEN
    RETURN NEW;
  END IF;

  IF LOWER(COALESCE(NEW.priority, 'Normal')) <> 'urgent' THEN
    RETURN NEW;
  END IF;

  v_date_ist := (COALESCE(NEW.scheduled_time, now()) AT TIME ZONE 'Asia/Kolkata')::date;
  v_dow := EXTRACT(DOW FROM v_date_ist)::integer;

  SELECT slot_duration_mins, COALESCE(buffer_mins, 0)
  INTO v_slot_duration, v_buffer
  FROM public.doctor_schedules
  WHERE doctor_id = NEW.doctor_id AND day_of_week = v_dow
  LIMIT 1;

  IF v_slot_duration IS NULL THEN
    v_slot_duration := public.get_branch_fallback_slot_duration(NEW.doctor_id);
  END IF;

  v_step_mins := GREATEST(5, COALESCE(v_slot_duration, 15)) + GREATEST(0, COALESCE(v_buffer, 0));

  UPDATE public.appointments
  SET
    scheduled_time = scheduled_time + make_interval(mins => v_step_mins),
    reschedule_reason = COALESCE(NULLIF(reschedule_reason, ''), 'Adjusted for emergency consultation'),
    updated_at = now()
  WHERE id <> NEW.id
    AND doctor_id = NEW.doctor_id
    AND (scheduled_time AT TIME ZONE 'Asia/Kolkata')::date = v_date_ist
    AND scheduled_time >= COALESCE(NEW.scheduled_time, now())
    AND LOWER(COALESCE(priority, 'Normal')) <> 'urgent'
    AND LOWER(COALESCE(status, '')) IN ('waiting', 'scheduled', 'confirmed');

  RETURN NEW;
END;
$emerg$;

DROP TRIGGER IF EXISTS trg_shift_queue_on_emergency ON public.appointments;
CREATE TRIGGER trg_shift_queue_on_emergency
  AFTER INSERT ON public.appointments
  FOR EACH ROW
  EXECUTE FUNCTION public.shift_queue_on_emergency_insert();

-- 4. Update confirm_whatsapp_booking to use Slot-Position Token
DROP FUNCTION IF EXISTS public.confirm_whatsapp_booking(uuid, text, text, timestamp with time zone, integer, text, text, uuid, text);
CREATE OR REPLACE FUNCTION public.confirm_whatsapp_booking(
  p_doctor_id uuid,
  p_patient_name text,
  p_phone_number text,
  p_scheduled_time timestamp with time zone,
  p_age integer DEFAULT NULL,
  p_gender text DEFAULT 'Other',
  p_priority text DEFAULT 'Normal',
  p_request_id uuid DEFAULT NULL,
  p_location_id text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $func$
#variable_conflict use_column
DECLARE
  v_target_doc uuid;
  v_doc_name text;
  v_doc_loc_id text;
  v_is_admin_doc boolean := false;
  v_location_id text;
  v_clinic_id uuid;
  v_branch RECORD;
  v_clean_name text;
  v_clean_phone text;
  v_last10 text;
  v_patient_id uuid;
  v_appointment_id uuid;
  v_daily_quota integer;
  v_slot_duration integer := 15;
  v_active_count integer;
  v_booking_time timestamptz;
  v_booking_date date;
  v_token_no integer;
  v_clinic_slug text;
  v_resolved_url text;
BEGIN
  v_target_doc := COALESCE(p_doctor_id, get_primary_doctor_id());
  SELECT full_name, clinic_id, location_id::text, COALESCE(is_admin_doctor, false), COALESCE(daily_quota, 30)
  INTO v_doc_name, v_clinic_id, v_doc_loc_id, v_is_admin_doc, v_daily_quota
  FROM public.doctors WHERE id = v_target_doc;

  IF p_location_id IS NOT NULL AND trim(p_location_id) <> '' THEN
    v_location_id := trim(p_location_id);
    IF NOT EXISTS (
      SELECT 1 FROM public.clinic_locations cl
      WHERE cl.id::text = v_location_id
        AND cl.clinic_id = v_clinic_id
    ) OR (
      v_doc_loc_id IS NOT NULL
      AND v_doc_loc_id <> v_location_id
      AND NOT v_is_admin_doc
    ) THEN
      RETURN jsonb_build_object(
        'success', false,
        'error_code', 'INVALID_BRANCH_DOCTOR',
        'error_message', 'Selected doctor does not consult at this branch.'
      );
    END IF;
  ELSE
    v_location_id := v_doc_loc_id;
    IF v_location_id IS NULL THEN
      SELECT id::text INTO v_location_id
      FROM public.clinic_locations
      WHERE clinic_id = v_clinic_id AND COALESCE(is_active, true) = true
      ORDER BY COALESCE(is_primary, false) DESC, created_at ASC
      LIMIT 1;
    END IF;
  END IF;

  SELECT * INTO v_branch FROM public.clinic_locations WHERE id::text = v_location_id;
  v_clinic_id := COALESCE(v_branch.clinic_id, v_clinic_id);
  v_slot_duration := GREATEST(5, COALESCE(v_branch.slot_duration_mins, 15));

  SELECT COALESCE(slug, public.generate_slug(name)) INTO v_clinic_slug
  FROM public.clinics WHERE id = v_clinic_id;

  v_resolved_url := COALESCE(
    NULLIF(v_branch.booking_url, ''),
    '/' || COALESCE(v_clinic_slug, 'clinic') ||
    CASE WHEN NULLIF(v_branch.branch_slug, '') IS NOT NULL THEN '/' || v_branch.branch_slug ELSE '' END || '/booking'
  );

  v_clean_name := trim(COALESCE(p_patient_name, ''));
  v_clean_phone := trim(COALESCE(p_phone_number, ''));
  v_last10 := RIGHT(regexp_replace(v_clean_phone, '[^0-9]', '', 'g'), 10);

  IF length(v_clean_name) < 2 THEN
    RETURN jsonb_build_object('success', false, 'error_code', 'MISSING_NAME', 'error_message', 'Patient Name is mandatory.');
  END IF;

  IF length(v_last10) < 10 THEN
    RETURN jsonb_build_object('success', false, 'error_code', 'MISSING_PHONE', 'error_message', 'Phone number is mandatory (min 10 digits).');
  END IF;

  v_booking_time := COALESCE(p_scheduled_time, now());
  v_booking_date := (v_booking_time AT TIME ZONE 'Asia/Kolkata')::date;
  v_daily_quota := public.get_effective_doctor_quota(v_target_doc, v_booking_date);

  PERFORM pg_advisory_xact_lock(hashtext('doc_slot:' || v_target_doc::text || ':' || v_booking_date::text));

  IF LOWER(COALESCE(p_priority, 'Normal')) <> 'urgent' AND EXISTS (
    SELECT 1 FROM public.appointments
    WHERE doctor_id = v_target_doc
      AND scheduled_time >= v_booking_time
      AND scheduled_time < v_booking_time + make_interval(mins => v_slot_duration)
      AND status NOT IN ('Cancelled', 'Reallocated')
  ) THEN
    RETURN jsonb_build_object('success', false, 'error_code', 'SLOT_TAKEN', 'error_message', 'This slot is already booked.');
  END IF;

  SELECT count(*) INTO v_active_count
  FROM public.appointments
  WHERE doctor_id = v_target_doc
    AND (scheduled_time AT TIME ZONE 'Asia/Kolkata')::date = v_booking_date
    AND status NOT IN ('Cancelled', 'Reallocated');

  IF v_active_count >= v_daily_quota AND LOWER(COALESCE(p_priority, 'Normal')) <> 'urgent' THEN
    RETURN jsonb_build_object('success', false, 'error_code', 'QUOTA_FULL', 'error_message', 'Daily quota reached.');
  END IF;

  v_token_no := public.calculate_fixed_slot_token(v_booking_time, v_target_doc);

  -- Match patient by BOTH phone (last 10 digits) AND full_name (case-insensitive)
  -- Same phone + same name -> reuse & update yearly age; same phone + different name -> new family patient
  SELECT id INTO v_patient_id
  FROM public.patients
  WHERE (
    phone_number = v_clean_phone
    OR RIGHT(regexp_replace(phone_number, '[^0-9]', '', 'g'), 10) = v_last10
  )
    AND LOWER(TRIM(COALESCE(full_name, ''))) = LOWER(v_clean_name)
  ORDER BY created_at DESC NULLS LAST
  LIMIT 1;

  IF v_patient_id IS NOT NULL THEN
    UPDATE public.patients
    SET phone_number = COALESCE(NULLIF(phone_number, ''), v_clean_phone),
        age = COALESCE(p_age, age),
        gender = COALESCE(NULLIF(p_gender, ''), gender),
        is_active = true,
        updated_at = now()
    WHERE id = v_patient_id;
  ELSE
    INSERT INTO public.patients (full_name, phone_number, age, gender, is_active)
    VALUES (v_clean_name, v_clean_phone, p_age, COALESCE(NULLIF(p_gender, ''), 'Other'), true)
    RETURNING id INTO v_patient_id;
  END IF;

  INSERT INTO public.appointments (
    patient_id, doctor_id, clinic_id, location_id,
    scheduled_time, status, visit_type, priority, queue_token_no
  )
  VALUES (
    v_patient_id, v_target_doc, v_clinic_id, v_location_id,
    v_booking_time, 'Waiting', 'WhatsApp Link', COALESCE(p_priority, 'Normal'), v_token_no
  )
  RETURNING id, queue_token_no INTO v_appointment_id, v_token_no;

  IF p_request_id IS NOT NULL THEN
    UPDATE public.whatsapp_requests
    SET status = 'booked',
        booking_stage = 'confirmed',
        patient_name = v_clean_name,
        patient_age = COALESCE(p_age, patient_age),
        patient_gender = COALESCE(NULLIF(p_gender, ''), patient_gender),
        preferred_date = v_booking_date,
        doctor_id = v_target_doc,
        doctor_name = v_doc_name,
        location_id = v_location_id,
        clinic_id = v_clinic_id,
        selected_slot = to_char(v_booking_time AT TIME ZONE 'Asia/Kolkata', 'hh12:mi AM'),
        slot_timestamp = v_booking_time,
        updated_at = now()
    WHERE id = p_request_id;
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'appointment_id', v_appointment_id,
    'patient_id', v_patient_id,
    'doctor_name', v_doc_name,
    'clinic_name', COALESCE(v_branch.clinic_name, (SELECT name FROM public.clinics WHERE id = v_clinic_id)),
    'branch_name', v_branch.branch_name,
    'branch_address', v_branch.address,
    'branch_landmark', v_branch.landmark,
    'branch_phone', v_branch.phone,
    'booking_url', v_resolved_url,
    'location_id', v_location_id,
    'patient_name', v_clean_name,
    'patient_age', p_age,
    'patient_gender', p_gender,
    'phone_number', v_clean_phone,
    'assigned_slot', to_char(v_booking_time AT TIME ZONE 'Asia/Kolkata', 'hh12:mi AM'),
    'scheduled_time', to_char(v_booking_time AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD"T"HH24:MI:SS"+05:30"'),
    'queue_token_no', v_token_no,
    'token_display', format('P%s', LPAD(v_token_no::text, 3, '0')),
    'visit_type', 'WhatsApp Link',
    'status', 'Waiting'
  );
END;
$func$;

-- 4b. Drop old 7-param overload and any uuid-first 12-param overload, keeping ONLY the canonical 12-param (text, text, uuid, ...) RPC
DROP FUNCTION IF EXISTS public.register_walk_in_patient(text, text, uuid, integer, text, text, timestamptz);
DROP FUNCTION IF EXISTS public.register_walk_in_patient(uuid, text, uuid, text, text, integer, text, text, text, text, text, timestamptz);

-- 4c. Update the 12-param Walk-in overload used by registerWalkinPatientDb
CREATE OR REPLACE FUNCTION public.register_walk_in_patient(
  p_clinic_id text DEFAULT NULL::text,
  p_location_id text DEFAULT NULL::text,
  p_doctor_id uuid DEFAULT NULL::uuid,
  p_full_name text DEFAULT NULL::text,
  p_phone_number text DEFAULT NULL::text,
  p_age integer DEFAULT NULL::integer,
  p_gender text DEFAULT 'Male'::text,
  p_blood_group text DEFAULT NULL::text,
  p_visit_type text DEFAULT 'Walk-in'::text,
  p_booking_channel text DEFAULT 'Walk-in'::text,
  p_priority text DEFAULT 'Normal'::text,
  p_scheduled_time timestamp with time zone DEFAULT NULL::timestamp with time zone
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
SET timezone = 'Asia/Kolkata'
AS $walkin12$
DECLARE
  v_target_doc uuid;
  v_doc_name text;
  v_doc_clinic_id uuid;
  v_doc_location_id text;
  v_clinic_id uuid;
  v_location_id text;
  v_patient_id uuid;
  v_appointment_id uuid;
  v_clean_phone text;
  v_clean_name text;
  v_last10 text;
  v_daily_quota integer := 30;
  v_today_count integer := 0;
  v_slot_duration integer := 15;
  v_buffer integer := 0;
  v_step_mins integer := 15;
  v_target_date date;
  v_dow integer;
  v_start_time time := time '09:00:00';
  v_end_time time := time '19:00:00';
  v_end_timestamptz timestamptz;
  v_candidate timestamptz;
  v_allocated_time timestamptz;
  v_suggested timestamptz;
  v_next_slot_str text;
  v_token_no integer;
  v_last_booked timestamptz;
BEGIN
  v_target_doc := COALESCE(p_doctor_id, get_primary_doctor_id());
  v_clean_name := trim(COALESCE(p_full_name, ''));
  v_clean_phone := trim(COALESCE(p_phone_number, ''));
  v_last10 := RIGHT(regexp_replace(v_clean_phone, '[^0-9]', '', 'g'), 10);

  IF length(v_clean_name) < 2 THEN
    RETURN jsonb_build_object('success', false, 'error_code', 'INVALID_NAME', 'error_message', 'Patient Name is mandatory.');
  END IF;

  IF length(v_last10) < 10 THEN
    RETURN jsonb_build_object('success', false, 'error_code', 'INVALID_PHONE', 'error_message', 'Phone Number is mandatory (min 10 digits).');
  END IF;

  SELECT full_name, clinic_id, location_id::text, COALESCE(daily_quota, 30)
  INTO v_doc_name, v_doc_clinic_id, v_doc_location_id, v_daily_quota
  FROM public.doctors
  WHERE id = v_target_doc;

  v_clinic_id := COALESCE(
    CASE WHEN NULLIF(BTRIM(p_clinic_id), '') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
         THEN BTRIM(p_clinic_id)::uuid ELSE NULL END,
    v_doc_clinic_id
  );
  v_location_id := COALESCE(NULLIF(BTRIM(p_location_id), ''), v_doc_location_id);

  v_target_date := (COALESCE(p_scheduled_time, now()) AT TIME ZONE 'Asia/Kolkata')::date;
  v_dow := EXTRACT(DOW FROM v_target_date)::integer;

  SELECT
    COALESCE(start_time, time '09:00:00'),
    COALESCE(end_time, time '19:00:00'),
    slot_duration_mins,
    COALESCE(buffer_mins, 0)
  INTO v_start_time, v_end_time, v_slot_duration, v_buffer
  FROM public.doctor_schedules
  WHERE doctor_id = v_target_doc AND day_of_week = v_dow
  LIMIT 1;

  IF v_slot_duration IS NULL THEN
    v_slot_duration := public.get_branch_fallback_slot_duration(v_target_doc);
  END IF;

  v_start_time := COALESCE(v_start_time, time '09:00:00');
  v_end_time := COALESCE(v_end_time, time '19:00:00');
  v_slot_duration := GREATEST(5, COALESCE(v_slot_duration, 15));
  v_buffer := GREATEST(0, COALESCE(v_buffer, 0));
  v_step_mins := v_slot_duration + v_buffer;

  PERFORM pg_advisory_xact_lock(hashtext('doc_slot:' || v_target_doc::text || ':' || v_target_date::text));

  v_daily_quota := public.get_effective_doctor_quota(v_target_doc, v_target_date);

  SELECT count(*) INTO v_today_count
  FROM public.appointments
  WHERE doctor_id = v_target_doc
    AND (scheduled_time AT TIME ZONE 'Asia/Kolkata')::date = v_target_date
    AND status NOT IN ('Cancelled', 'Reallocated');

  IF v_today_count >= v_daily_quota AND LOWER(COALESCE(p_priority, 'Normal')) <> 'urgent' THEN
    RETURN jsonb_build_object(
      'success', false,
      'error_code', 'QUOTA_FULL',
      'error_message', format('Daily quota of %s visits reached. Mark priority as Urgent for emergency walk-in.', v_daily_quota)
    );
  END IF;

  v_end_timestamptz := (v_target_date::text || ' ' || v_end_time::text || ' Asia/Kolkata')::timestamptz;

  IF p_scheduled_time IS NOT NULL THEN
    v_candidate := date_trunc('minute', p_scheduled_time);

    IF LOWER(COALESCE(p_priority, 'Normal')) <> 'urgent' AND EXISTS (
      SELECT 1 FROM public.appointments
      WHERE doctor_id = v_target_doc
        AND scheduled_time >= v_candidate
        AND scheduled_time < v_candidate + make_interval(mins => v_step_mins)
        AND status NOT IN ('Cancelled', 'Reallocated')
    ) THEN
      v_suggested := v_candidate + make_interval(mins => v_step_mins);
      WHILE v_suggested < v_end_timestamptz LOOP
        IF NOT EXISTS (
          SELECT 1 FROM public.appointments
          WHERE doctor_id = v_target_doc
            AND scheduled_time >= v_suggested
            AND scheduled_time < v_suggested + make_interval(mins => v_step_mins)
            AND status NOT IN ('Cancelled', 'Reallocated')
        ) THEN
          v_next_slot_str := to_char(v_suggested AT TIME ZONE 'Asia/Kolkata', 'hh12:mi AM');
          EXIT;
        END IF;
        v_suggested := v_suggested + make_interval(mins => v_step_mins);
      END LOOP;

      RETURN jsonb_build_object(
        'success', false,
        'error_code', 'SLOT_TAKEN',
        'error_message', format('Slot %s is already booked. Next available slot is %s.', to_char(v_candidate AT TIME ZONE 'Asia/Kolkata', 'hh12:mi AM'), COALESCE(v_next_slot_str, 'later today')),
        'requested_slot', to_char(v_candidate AT TIME ZONE 'Asia/Kolkata', 'hh12:mi AM'),
        'suggested_next_slot', v_next_slot_str
      );
    END IF;

    v_allocated_time := v_candidate;
  ELSE
    SELECT (elem->>'scheduled_time')::timestamptz
    INTO v_allocated_time
    FROM jsonb_array_elements(
      COALESCE(public.get_doctor_available_slots(v_target_doc, v_target_date)->'slots', '[]'::jsonb)
    ) AS elem
    WHERE (
      LOWER(COALESCE(p_priority, 'Normal')) = 'urgent'
      AND (elem->>'scheduled_time')::timestamptz >= now()
    ) OR (
      COALESCE((elem->>'is_available')::boolean, false) = true
      AND (elem->>'scheduled_time')::timestamptz >= now()
    )
    ORDER BY (elem->>'scheduled_time')::timestamptz ASC
    LIMIT 1;

    IF v_allocated_time IS NULL THEN
      SELECT max(scheduled_time) INTO v_last_booked
      FROM public.appointments
      WHERE doctor_id = v_target_doc
        AND (scheduled_time AT TIME ZONE 'Asia/Kolkata')::date = v_target_date
        AND status NOT IN ('Cancelled', 'Reallocated');

      v_allocated_time := GREATEST(
        date_trunc('minute', now()),
        date_trunc('minute', COALESCE(v_last_booked, now()) + make_interval(mins => v_step_mins))
      );
    END IF;
  END IF;

  -- Match patient by BOTH phone (last 10 digits) AND full_name (case-insensitive)
  SELECT id INTO v_patient_id
  FROM public.patients
  WHERE (
    phone_number = v_clean_phone
    OR RIGHT(regexp_replace(phone_number, '[^0-9]', '', 'g'), 10) = v_last10
  )
    AND LOWER(TRIM(COALESCE(full_name, ''))) = LOWER(v_clean_name)
  ORDER BY created_at DESC NULLS LAST
  LIMIT 1;

  IF v_patient_id IS NULL THEN
    INSERT INTO public.patients (full_name, phone_number, age, gender, blood_group, is_active)
    VALUES (v_clean_name, v_clean_phone, p_age, COALESCE(NULLIF(p_gender, ''), 'Other'), p_blood_group, true)
    RETURNING id INTO v_patient_id;
  ELSE
    UPDATE public.patients
    SET age = COALESCE(p_age, age),
        gender = COALESCE(NULLIF(p_gender, ''), gender),
        blood_group = COALESCE(NULLIF(p_blood_group, ''), blood_group),
        is_active = true,
        updated_at = now()
    WHERE id = v_patient_id;
  END IF;

  INSERT INTO public.appointments (
    patient_id, doctor_id, clinic_id, location_id,
    scheduled_time, status, visit_type, booking_channel, priority
  )
  VALUES (
    v_patient_id, v_target_doc, v_clinic_id, v_location_id,
    v_allocated_time, 'Waiting', COALESCE(NULLIF(p_visit_type, ''), 'Walk-in'),
    COALESCE(NULLIF(p_booking_channel, ''), 'Walk-in'), COALESCE(p_priority, 'Normal')
  )
  RETURNING id, queue_token_no INTO v_appointment_id, v_token_no;

  RETURN jsonb_build_object(
    'success', true,
    'appointment_id', v_appointment_id,
    'patient_id', v_patient_id,
    'doctor_name', COALESCE(v_doc_name, 'Doctor'),
    'patient_name', v_clean_name,
    'phone_number', v_clean_phone,
    'queue_token_no', v_token_no,
    'token_display', format('P%s', LPAD(v_token_no::text, 3, '0')),
    'allocated_slot', to_char(v_allocated_time AT TIME ZONE 'Asia/Kolkata', 'hh12:mi AM'),
    'scheduled_time', to_char(v_allocated_time AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD"T"HH24:MI:SS"+05:30"'),
    'visit_type', COALESCE(NULLIF(p_visit_type, ''), 'Walk-in'),
    'status', 'Waiting'
  );
END;
$walkin12$;

GRANT EXECUTE ON FUNCTION public.register_walk_in_patient(text, text, uuid, text, text, integer, text, text, text, text, text, timestamptz) TO anon, authenticated, service_role;

-- 5. Re-calculate today's Normal tokens to slot-position order (Emergency stays > daily_quota)
UPDATE public.appointments a
SET queue_token_no = CASE
  WHEN LOWER(COALESCE(a.priority, 'Normal')) = 'urgent' THEN a.queue_token_no
  ELSE public.calculate_fixed_slot_token(a.scheduled_time, a.doctor_id)
END
WHERE (COALESCE(a.scheduled_time, a.created_at) AT TIME ZONE 'Asia/Kolkata')::date
      = (now() AT TIME ZONE 'Asia/Kolkata')::date
  AND a.status NOT IN ('Cancelled', 'Reallocated');

NOTIFY pgrst, 'reload schema';
