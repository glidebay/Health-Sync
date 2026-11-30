-- ════════════════════════════════════════════════════════════════════════════
-- FIX: register_walk_in_patient (12-Param Canonical RPC)
-- Fixes:
--   1. duplicate key value violates unique constraint "idx_no_double_booking"
--      (auto-bumps v_booking_time in a safe retry loop on unique_violation)
--   2. Reads branch-scoped allow_quota_override::<location_id> with global fallback
--   3. Uses direct doctors.location_id (no doctor_branch_assignments dependency)
--   4. Drops conflicting overloads so PostgREST resolves the 12-param call cleanly
-- ════════════════════════════════════════════════════════════════════════════

DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT oid::regprocedure AS func_sig
    FROM pg_proc
    WHERE proname = 'register_walk_in_patient'
      AND pronamespace = 'public'::regnamespace
  LOOP
    EXECUTE 'DROP FUNCTION ' || r.func_sig || ' CASCADE;';
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.register_walk_in_patient(
  p_clinic_id       text DEFAULT NULL,
  p_location_id     text DEFAULT NULL,
  p_doctor_id       uuid DEFAULT NULL,
  p_full_name       text DEFAULT NULL,
  p_phone_number    text DEFAULT NULL,
  p_age             integer DEFAULT NULL,
  p_gender          text DEFAULT 'Male',
  p_blood_group     text DEFAULT NULL,
  p_visit_type      text DEFAULT 'Walk-in',
  p_booking_channel text DEFAULT 'Walk-in',
  p_priority        text DEFAULT 'Normal',
  p_scheduled_time  timestamptz DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $func$
#variable_conflict use_column
DECLARE
  v_clean_name text;
  v_clean_phone text;
  v_today_ist date := (now() AT TIME ZONE 'Asia/Kolkata')::date;
  v_resolved_clinic_id uuid;
  v_resolved_loc_id text;
  v_branch_name text;
  v_daily_quota integer := 40;
  v_slot_duration integer := 15;
  v_resolved_doc_id uuid;
  v_doctor_name text;
  v_allow_override text := 'true';
  v_today_count integer := 0;
  v_booking_time timestamptz;
  v_start_time time;
  v_end_time time;
  v_start_timestamptz timestamptz;
  v_end_timestamptz timestamptz;
  v_candidate_slot timestamptz;
  v_found boolean := false;
  v_patient_id uuid;
  v_token_no integer := 1;
  v_appointment_id uuid;
  v_retry integer := 0;
  v_inserted boolean := false;
BEGIN
  -- 1. Validate Input
  v_clean_name := trim(COALESCE(p_full_name, ''));
  IF length(v_clean_name) < 2 THEN
    RETURN jsonb_build_object('success', false, 'error_code', 'INVALID_NAME', 'error_message', 'Patient name must be at least 2 characters long.');
  END IF;

  v_clean_phone := regexp_replace(COALESCE(p_phone_number, ''), '[^0-9]', '', 'g');
  IF length(v_clean_phone) < 10 THEN
    v_clean_phone := to_char(extract(epoch FROM now())::bigint, 'FM9999999999');
  END IF;

  -- 2. Resolve Branch
  IF p_location_id IS NOT NULL AND trim(p_location_id) <> '' THEN
    SELECT loc.id, loc.branch_name, loc.clinic_id, COALESCE(loc.daily_quota, 40), COALESCE(loc.slot_duration_mins, 15)
    INTO v_resolved_loc_id, v_branch_name, v_resolved_clinic_id, v_daily_quota, v_slot_duration
    FROM public.clinic_locations loc
    WHERE loc.id::text = trim(p_location_id) AND COALESCE(loc.is_active, true) = true
    LIMIT 1;
  ELSIF p_clinic_id IS NOT NULL AND trim(p_clinic_id) <> '' THEN
    SELECT loc.id, loc.branch_name, loc.clinic_id, COALESCE(loc.daily_quota, 40), COALESCE(loc.slot_duration_mins, 15)
    INTO v_resolved_loc_id, v_branch_name, v_resolved_clinic_id, v_daily_quota, v_slot_duration
    FROM public.clinic_locations loc
    WHERE loc.clinic_id::text = trim(p_clinic_id) AND COALESCE(loc.is_active, true) = true
    ORDER BY COALESCE(loc.is_primary, false) DESC, loc.created_at ASC
    LIMIT 1;
  END IF;

  IF v_resolved_loc_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error_code', 'BRANCH_NOT_FOUND', 'error_message', 'Selected clinic branch is invalid or inactive.');
  END IF;

  IF p_clinic_id IS NOT NULL AND trim(p_clinic_id) <> '' THEN
    v_resolved_clinic_id := p_clinic_id::uuid;
  END IF;

  -- 3. Direct Doctor Resolution via doctors.location_id
  IF p_doctor_id IS NOT NULL THEN
    SELECT d.id, d.full_name, COALESCE(d.daily_quota, v_daily_quota)
    INTO v_resolved_doc_id, v_doctor_name, v_daily_quota
    FROM public.doctors d
    WHERE d.id = p_doctor_id
      AND COALESCE(d.is_active, true) = true
      AND (d.is_deleted IS NULL OR d.is_deleted = false);

    IF v_resolved_doc_id IS NULL THEN
      RETURN jsonb_build_object('success', false, 'error_code', 'DOCTOR_NOT_FOUND', 'error_message', 'Selected doctor not found.');
    END IF;
  ELSE
    SELECT d.id, d.full_name, COALESCE(d.daily_quota, v_daily_quota)
    INTO v_resolved_doc_id, v_doctor_name, v_daily_quota
    FROM public.doctors d
    WHERE d.clinic_id = v_resolved_clinic_id
      AND COALESCE(d.is_active, true) = true
      AND (d.is_deleted IS NULL OR d.is_deleted = false)
      AND (d.location_id = v_resolved_loc_id OR d.location_id IS NULL OR COALESCE(d.is_admin_doctor, false) = true)
    ORDER BY (d.location_id = v_resolved_loc_id) DESC, d.is_admin_doctor ASC, d.full_name ASC
    LIMIT 1;

    IF v_resolved_doc_id IS NULL THEN
      RETURN jsonb_build_object('success', false, 'error_code', 'NO_DOCTOR_AVAILABLE', 'error_message', 'No active doctor found at ' || v_branch_name || '.');
    END IF;
  END IF;

  -- 4. Quota Gate (prefer branch-scoped allow_quota_override::<location_id>)
  SELECT COALESCE(
    (SELECT value FROM public.app_config WHERE key = 'allow_quota_override::' || v_resolved_loc_id LIMIT 1),
    (SELECT value FROM public.app_config WHERE key = 'allow_quota_override' LIMIT 1),
    'true'
  ) INTO v_allow_override;

  PERFORM 1 FROM public.doctors WHERE id = v_resolved_doc_id FOR UPDATE;

  SELECT count(*) INTO v_today_count
  FROM public.appointments
  WHERE doctor_id = v_resolved_doc_id
    AND location_id::text = v_resolved_loc_id
    AND (scheduled_time AT TIME ZONE 'Asia/Kolkata')::date = v_today_ist
    AND status NOT IN ('Cancelled', 'Reallocated');

  IF v_today_count >= v_daily_quota THEN
    IF lower(trim(COALESCE(p_priority, 'Normal'))) = 'urgent'
       AND trim(both '"' from lower(trim(COALESCE(v_allow_override, 'true')))) = 'true' THEN
      NULL;
    ELSE
      RETURN jsonb_build_object(
        'success', false,
        'error_code', 'QUOTA_FULL',
        'error_message', v_doctor_name || ' has reached daily quota of ' || v_daily_quota || ' at ' || v_branch_name || '.'
      );
    END IF;
  END IF;

  -- 5. Calculate Non-Colliding Slot Time
  IF p_scheduled_time IS NOT NULL THEN
    v_booking_time := p_scheduled_time;
    WHILE EXISTS (
      SELECT 1 FROM public.appointments
      WHERE doctor_id = v_resolved_doc_id
        AND scheduled_time = v_booking_time
        AND status NOT IN ('Cancelled', 'Reallocated')
    ) LOOP
      v_booking_time := v_booking_time + interval '1 minute';
    END LOOP;
  ELSE
    SELECT start_time, end_time INTO v_start_time, v_end_time
    FROM public.doctor_schedules
    WHERE doctor_id = v_resolved_doc_id
      AND day_of_week IN (
        extract(dow FROM v_today_ist)::smallint,
        extract(isodow FROM v_today_ist)::smallint
      )
    LIMIT 1;

    v_start_time := COALESCE(v_start_time, time '08:00:00');
    v_end_time   := COALESCE(v_end_time,   time '22:00:00');
    v_start_timestamptz := (v_today_ist || ' ' || v_start_time || ' Asia/Kolkata')::timestamptz;
    v_end_timestamptz   := (v_today_ist || ' ' || v_end_time   || ' Asia/Kolkata')::timestamptz;

    IF now() < v_start_timestamptz THEN
      v_candidate_slot := v_start_timestamptz;
    ELSE
      v_candidate_slot := date_trunc('hour', now()) +
        (ceil(extract(minute FROM now())::numeric / v_slot_duration) * v_slot_duration * interval '1 minute');
      IF v_candidate_slot <= now() THEN
        v_candidate_slot := v_candidate_slot + (v_slot_duration || ' minutes')::interval;
      END IF;
    END IF;

    WHILE v_candidate_slot < v_end_timestamptz LOOP
      IF NOT EXISTS (
        SELECT 1 FROM public.appointments
        WHERE doctor_id = v_resolved_doc_id
          AND scheduled_time = v_candidate_slot
          AND status NOT IN ('Cancelled', 'Reallocated')
      ) THEN
        v_found := true;
        v_booking_time := v_candidate_slot;
        EXIT;
      END IF;
      v_candidate_slot := v_candidate_slot + (v_slot_duration || ' minutes')::interval;
    END LOOP;

    IF NOT v_found THEN
      -- Doctor schedule hours ended or all today's slots are full:
      -- Only allow if Urgent priority AND allow_quota_override is enabled
      IF lower(trim(COALESCE(p_priority, 'Normal'))) = 'urgent'
         AND trim(both '"' from lower(trim(COALESCE(v_allow_override, 'true')))) = 'true' THEN
        v_booking_time := date_trunc('minute', now());
        WHILE EXISTS (
          SELECT 1 FROM public.appointments
          WHERE doctor_id = v_resolved_doc_id
            AND scheduled_time = v_booking_time
            AND status NOT IN ('Cancelled', 'Reallocated')
        ) LOOP
          v_booking_time := v_booking_time + interval '1 minute';
        END LOOP;
      ELSE
        RETURN jsonb_build_object(
          'success', false,
          'error_code', 'QUOTA_FULL',
          'error_message', v_doctor_name || '''s consultation hours / available slots for today have ended at ' || v_branch_name || '.'
        );
      END IF;
    END IF;
  END IF;

  -- 6. Patient Identity Resolution (Phone + Name Composite Matching)
  SELECT id INTO v_patient_id
  FROM public.patients
  WHERE right(regexp_replace(COALESCE(phone_number, ''), '[^0-9]', '', 'g'), 10) = right(v_clean_phone, 10)
    AND lower(trim(full_name)) = lower(v_clean_name)
  LIMIT 1;

  IF v_patient_id IS NOT NULL THEN
    IF EXISTS (
      SELECT 1 FROM public.appointments
      WHERE patient_id = v_patient_id
        AND doctor_id = v_resolved_doc_id
        AND location_id::text = v_resolved_loc_id
        AND (scheduled_time AT TIME ZONE 'Asia/Kolkata')::date = v_today_ist
        AND status IN ('Waiting', 'In Progress')
    ) THEN
      RETURN jsonb_build_object(
        'success', false,
        'error_code', 'DUPLICATE_VISIT',
        'error_message', v_clean_name || ' already has an active waiting token today with ' || v_doctor_name || '.'
      );
    END IF;

    UPDATE public.patients
    SET age = COALESCE(p_age, age),
        gender = COALESCE(p_gender, gender)
    WHERE id = v_patient_id;
  ELSE
    INSERT INTO public.patients (full_name, phone_number, age, gender)
    VALUES (v_clean_name, right(v_clean_phone, 10), p_age, p_gender)
    RETURNING id INTO v_patient_id;
  END IF;

  -- 7. Generate Sequential Token
  SELECT COALESCE(MAX(queue_token_no), 0) + 1 INTO v_token_no
  FROM public.appointments
  WHERE location_id::text = v_resolved_loc_id
    AND (scheduled_time AT TIME ZONE 'Asia/Kolkata')::date = v_today_ist
    AND status NOT IN ('Cancelled', 'Reallocated');

  -- 8. Atomic Insert with Retry Loop on idx_no_double_booking
  WHILE NOT v_inserted AND v_retry < 50 LOOP
    BEGIN
      INSERT INTO public.appointments (
        patient_id, doctor_id, location_id, clinic_id,
        scheduled_time, status, visit_type, booking_channel, priority, queue_token_no
      )
      VALUES (
        v_patient_id,
        v_resolved_doc_id,
        v_resolved_loc_id,
        v_resolved_clinic_id,
        v_booking_time,
        'Waiting',
        COALESCE(NULLIF(trim(p_visit_type), ''), 'Walk-in'),
        COALESCE(NULLIF(trim(p_booking_channel), ''), 'Walk-in'),
        COALESCE(NULLIF(trim(p_priority), ''), 'Normal'),
        v_token_no
      )
      RETURNING id INTO v_appointment_id;

      v_inserted := true;
    EXCEPTION WHEN unique_violation THEN
      v_retry := v_retry + 1;
      v_booking_time := v_booking_time + interval '1 minute';
    END;
  END LOOP;

  IF NOT v_inserted THEN
    RETURN jsonb_build_object(
      'success', false,
      'error_code', 'SLOT_CONTENTION',
      'error_message', 'Unable to allocate a free walk-in slot due to concurrent bookings. Please try again.'
    );
  END IF;

  RETURN jsonb_build_object(
    'success',        true,
    'appointment_id', v_appointment_id,
    'patient_id',     v_patient_id,
    'patient_name',   v_clean_name,
    'doctor_name',    v_doctor_name,
    'branch_name',    v_branch_name,
    'status',         'Waiting',
    'queue_token_no', v_token_no,
    'slot_time',      to_char(v_booking_time AT TIME ZONE 'Asia/Kolkata', 'hh12:mi AM'),
    'quota_status',   (v_today_count + 1) || '/' || v_daily_quota
  );
END;
$func$;

GRANT EXECUTE ON FUNCTION public.register_walk_in_patient(text, text, uuid, text, text, integer, text, text, text, text, text, timestamptz)
  TO anon, authenticated, service_role;
