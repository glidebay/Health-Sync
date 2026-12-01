-- ════════════════════════════════════════════════════════════════════════════
-- FIX v2: SLOT AVAILABILITY OVERLAP, RESCHEDULE RPC, WHATSAPP 9-PARAM RPC,
--         AND UNIQUE BRANCH-WIDE TOKENS
-- Fixes over v1:
--   1. Restores the canonical 9-param confirm_whatsapp_booking signature expected
--      by whatsapp_webhook_v15.ts (p_age, p_gender, p_request_id included)
--      while enforcing branch-wide unique tokens + interval-overlap guard.
--   2. get_doctor_available_slots: IST date, interval overlap (:05/:20/:35/:50),
--      and marks past slots (v_slot_start <= now()) as is_available = false.
--   3. reschedule_appointment_advanced: checks interval overlap on new_slot and
--      respects branch-scoped allow_quota_override::<location_id> on emergency.
--   4. ensure_unique_branch_token BEFORE INSERT trigger on appointments:
--      guarantees unique queue_token_no per branch/clinic + IST date across
--      Walk-in, WhatsApp, Online Portal, and Direct Inserts.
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
      'confirm_whatsapp_booking'
    )
      AND pronamespace = 'public'::regnamespace
  LOOP
    EXECUTE 'DROP FUNCTION ' || r.func_sig || ' CASCADE;';
  END LOOP;
END $$;

-- ----------------------------------------------------------------------------
-- 1. TRIGGER: Guarantee unique branch-wide queue_token_no per IST day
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

-- Backfill: Re-sequence any branch + IST day that currently has duplicate or missing
-- queue_token_no values in strict first-booked (created_at ASC) order
WITH dup_groups AS (
  SELECT
    COALESCE(location_id::text, clinic_id::text, 'global') AS scope_key,
    (COALESCE(scheduled_time, created_at) AT TIME ZONE 'Asia/Kolkata')::date AS day_ist
  FROM public.appointments
  GROUP BY 1, 2
  HAVING COUNT(*) <> COUNT(DISTINCT queue_token_no)
      OR MIN(COALESCE(queue_token_no, 0)) <= 0
),
ranked AS (
  SELECT
    a.id,
    ROW_NUMBER() OVER (
      PARTITION BY COALESCE(a.location_id::text, a.clinic_id::text, 'global'),
                   (COALESCE(a.scheduled_time, a.created_at) AT TIME ZONE 'Asia/Kolkata')::date
      ORDER BY a.created_at ASC, a.scheduled_time ASC, a.id ASC
    ) AS new_token_no
  FROM public.appointments a
  JOIN dup_groups d
    ON COALESCE(a.location_id::text, a.clinic_id::text, 'global') = d.scope_key
   AND (COALESCE(a.scheduled_time, a.created_at) AT TIME ZONE 'Asia/Kolkata')::date = d.day_ist
)
UPDATE public.appointments a
SET queue_token_no = r.new_token_no
FROM ranked r
WHERE a.id = r.id
  AND a.queue_token_no IS DISTINCT FROM r.new_token_no;

-- ----------------------------------------------------------------------------
-- 2. GET DOCTOR AVAILABLE SLOTS (IST + Interval-Overlap + Past-Time Aware)
-- ----------------------------------------------------------------------------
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
  v_slot_duration int;
  v_quota int;
  v_booked_count int;
  v_curr_time time;
  v_slot_start timestamptz;
  v_slot_end timestamptz;
  v_is_booked boolean;
  v_is_past boolean;
  v_is_available boolean;
  v_slots jsonb := '[]'::jsonb;
  v_total_slots int := 0;
  v_available_count int := 0;
BEGIN
  v_day_of_week := EXTRACT(DOW FROM p_date);

  SELECT * INTO v_override
  FROM public.daily_schedules
  WHERE doctor_id = p_doctor_id AND date = p_date;

  IF FOUND AND v_override.is_holiday THEN
    RETURN jsonb_build_object(
      'is_holiday', true,
      'reason', COALESCE(v_override.reason, 'Doctor is on Leave / Clinic Holiday'),
      'slots', '[]'::jsonb,
      'available_count', 0
    );
  END IF;

  SELECT * INTO v_shift
  FROM public.doctor_schedules
  WHERE doctor_id = p_doctor_id AND day_of_week = v_day_of_week AND is_active = true
  LIMIT 1;

  IF NOT FOUND THEN
    v_shift.start_time := '09:00:00'::time;
    v_shift.end_time := '19:00:00'::time;
    v_shift.slot_duration_mins := 15;
  END IF;

  SELECT COALESCE(value::int, 15) INTO v_slot_duration
  FROM public.app_config
  WHERE key = 'slot_duration_mins';
  v_slot_duration := GREATEST(5, COALESCE(v_shift.slot_duration_mins, v_slot_duration, 15));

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

  WHILE v_curr_time < v_shift.end_time LOOP
    v_slot_start := (p_date::text || ' ' || v_curr_time::text || ' Asia/Kolkata')::timestamptz;
    v_slot_end := v_slot_start + make_interval(mins => v_slot_duration);
    v_total_slots := v_total_slots + 1;

    SELECT EXISTS (
      SELECT 1 FROM public.appointments
      WHERE doctor_id = p_doctor_id
        AND scheduled_time >= v_slot_start
        AND scheduled_time < v_slot_end
        AND status NOT IN ('Cancelled', 'Reallocated')
    ) INTO v_is_booked;

    v_is_past := (v_slot_start <= now());
    v_is_available := (NOT v_is_booked AND NOT v_is_past AND v_booked_count < v_quota);

    IF v_is_available THEN
      v_available_count := v_available_count + 1;
    END IF;

    v_slots := v_slots || jsonb_build_object(
      'time_str', to_char(v_slot_start AT TIME ZONE 'Asia/Kolkata', 'hh12:mi AM'),
      'scheduled_time', to_char(v_slot_start AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD"T"HH24:MI:SS"+05:30"'),
      'duration_mins', v_slot_duration,
      'is_booked', v_is_booked,
      'is_available', v_is_available,
      'is_past', v_is_past
    );

    v_curr_time := (v_curr_time + make_interval(mins => v_slot_duration))::time;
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
$func$;

-- ----------------------------------------------------------------------------
-- 3. CONFIRM WHATSAPP BOOKING (Canonical 9-Param Signature + Branch Token Lock)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.confirm_whatsapp_booking(
  p_doctor_id uuid DEFAULT NULL,
  p_patient_name text DEFAULT NULL,
  p_phone_number text DEFAULT NULL,
  p_scheduled_time timestamptz DEFAULT NULL,
  p_age integer DEFAULT NULL,
  p_gender text DEFAULT NULL,
  p_priority text DEFAULT 'Normal',
  p_request_id uuid DEFAULT NULL,
  p_location_id text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
SET timezone = 'Asia/Kolkata'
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
  v_scope text;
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
  v_scope := COALESCE(v_location_id, v_clinic_id::text, 'global');

  PERFORM pg_advisory_xact_lock(hashtext('doc_slot:' || v_target_doc::text || ':' || v_booking_date::text));
  PERFORM pg_advisory_xact_lock(hashtext('branch_token:' || v_scope || ':' || v_booking_date::text));

  IF EXISTS (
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

  IF v_active_count >= v_daily_quota AND COALESCE(p_priority, 'Normal') <> 'Urgent' THEN
    RETURN jsonb_build_object('success', false, 'error_code', 'QUOTA_FULL', 'error_message', 'Daily quota reached.');
  END IF;

  SELECT COALESCE(MAX(queue_token_no), 0) + 1 INTO v_token_no
  FROM public.appointments
  WHERE COALESCE(location_id::text, clinic_id::text, 'global') = v_scope
    AND (scheduled_time AT TIME ZONE 'Asia/Kolkata')::date = v_booking_date;

  SELECT id INTO v_patient_id
  FROM public.patients
  WHERE phone_number = v_clean_phone
     OR RIGHT(regexp_replace(phone_number, '[^0-9]', '', 'g'), 10) = v_last10
  ORDER BY created_at DESC NULLS LAST
  LIMIT 1;

  IF v_patient_id IS NOT NULL THEN
    UPDATE public.patients
    SET full_name = v_clean_name,
        phone_number = COALESCE(NULLIF(phone_number, ''), v_clean_phone),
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
  RETURNING id INTO v_appointment_id;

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

-- ----------------------------------------------------------------------------
-- 4. RESCHEDULE APPOINTMENT ADVANCED (Overlap Guard + Branch Override Check)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.reschedule_appointment_advanced(
  p_appointment_id uuid,
  p_mode text,
  p_new_doctor_id uuid DEFAULT NULL,
  p_delay_minutes integer DEFAULT 15,
  p_swap_waiting_appointment_id uuid DEFAULT NULL,
  p_shift_all_waiting boolean DEFAULT false,
  p_new_scheduled_time timestamptz DEFAULT NULL,
  p_reason text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $func$
#variable_conflict use_column
DECLARE
  v_appt RECORD;
  v_orig_time timestamptz;
  v_target_time timestamptz;
  v_target_doc uuid;
  v_slot_duration int := 15;
  v_shifted_count integer := 0;
  v_allow_override text := 'true';
  v_norm_mode text;
BEGIN
  SELECT * INTO v_appt
  FROM public.appointments
  WHERE id = p_appointment_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error_code', 'NOT_FOUND', 'error_message', 'Appointment not found.');
  END IF;

  v_orig_time := COALESCE(v_appt.scheduled_time, now());
  v_target_doc := COALESCE(p_new_doctor_id, v_appt.doctor_id);
  v_norm_mode := lower(replace(trim(COALESCE(p_mode, '')), ' ', '_'));

  SELECT GREATEST(5, COALESCE(slot_duration_mins, 15))
  INTO v_slot_duration
  FROM public.clinic_locations
  WHERE id::text = v_appt.location_id::text
  LIMIT 1;
  v_slot_duration := COALESCE(v_slot_duration, 15);

  IF v_norm_mode = 'reassign_doctor' AND p_new_doctor_id IS NOT NULL THEN
    UPDATE public.appointments
    SET doctor_id = p_new_doctor_id,
        updated_at = now()
    WHERE id = p_appointment_id;

    INSERT INTO public.appointment_logs (appointment_id, action, reason)
    VALUES (p_appointment_id, 'reassigned', COALESCE(p_reason, 'Doctor reassigned'));

  ELSIF v_norm_mode = 'patient_late' THEN
    v_target_time := v_orig_time + make_interval(mins => GREATEST(5, COALESCE(p_delay_minutes, 15)));

    UPDATE public.appointments
    SET scheduled_time = v_target_time,
        updated_at = now()
    WHERE id = p_appointment_id;

    INSERT INTO public.appointment_logs (appointment_id, action, reason)
    VALUES (p_appointment_id, 'rescheduled', COALESCE(p_reason, 'Patient Late (+' || COALESCE(p_delay_minutes, 15) || 'm)'));

    IF p_swap_waiting_appointment_id IS NOT NULL THEN
      UPDATE public.appointments
      SET scheduled_time = v_orig_time,
          updated_at = now()
      WHERE id = p_swap_waiting_appointment_id;

      INSERT INTO public.appointment_logs (appointment_id, action, reason)
      VALUES (p_swap_waiting_appointment_id, 'swapped', 'Moved into earlier slot after patient delay');
    END IF;

  ELSIF v_norm_mode = 'doctor_delay' THEN
    IF p_shift_all_waiting THEN
      UPDATE public.appointments
      SET scheduled_time = scheduled_time + make_interval(mins => GREATEST(5, COALESCE(p_delay_minutes, 15))),
          updated_at = now()
      WHERE doctor_id = v_appt.doctor_id
        AND lower(COALESCE(status, '')) = 'waiting'
        AND scheduled_time >= v_orig_time
        AND (scheduled_time AT TIME ZONE 'Asia/Kolkata')::date = (v_orig_time AT TIME ZONE 'Asia/Kolkata')::date;
      GET DIAGNOSTICS v_shifted_count = ROW_COUNT;
    ELSE
      UPDATE public.appointments
      SET scheduled_time = v_orig_time + make_interval(mins => GREATEST(5, COALESCE(p_delay_minutes, 15))),
          updated_at = now()
      WHERE id = p_appointment_id;
      v_shifted_count := 1;
    END IF;

    INSERT INTO public.appointment_logs (appointment_id, action, reason)
    VALUES (p_appointment_id, 'doctor_delay', COALESCE(p_reason, 'Doctor Delayed (+' || COALESCE(p_delay_minutes, 15) || 'm)'));

  ELSIF v_norm_mode = 'emergency' THEN
    SELECT COALESCE(
      (SELECT value FROM public.app_config WHERE key = 'allow_quota_override::' || v_appt.location_id::text LIMIT 1),
      (SELECT value FROM public.app_config WHERE key = 'allow_quota_override' LIMIT 1),
      'true'
    ) INTO v_allow_override;

    IF trim(both '"' from lower(trim(COALESCE(v_allow_override, 'true')))) = 'false' THEN
      RETURN jsonb_build_object('success', false, 'error_code', 'OVERRIDE_DISABLED', 'error_message', 'Emergency quota override is disabled in branch settings.');
    END IF;

    UPDATE public.appointments
    SET priority = 'Urgent',
        scheduled_time = LEAST(v_orig_time, now()),
        updated_at = now()
    WHERE id = p_appointment_id;

    INSERT INTO public.appointment_logs (appointment_id, action, reason)
    VALUES (p_appointment_id, 'emergency_priority', COALESCE(p_reason, 'Marked Urgent - Front of Queue'));

  ELSIF v_norm_mode = 'new_slot' AND p_new_scheduled_time IS NOT NULL THEN
    v_target_time := p_new_scheduled_time;

    IF EXISTS (
      SELECT 1 FROM public.appointments
      WHERE doctor_id = v_target_doc
        AND id <> p_appointment_id
        AND scheduled_time >= v_target_time
        AND scheduled_time < v_target_time + make_interval(mins => v_slot_duration)
        AND status NOT IN ('Cancelled', 'Reallocated')
    ) THEN
      RETURN jsonb_build_object('success', false, 'error_code', 'SLOT_TAKEN', 'error_message', 'Target slot is already booked.');
    END IF;

    UPDATE public.appointments
    SET scheduled_time = v_target_time,
        doctor_id = v_target_doc,
        updated_at = now()
    WHERE id = p_appointment_id;

    INSERT INTO public.appointment_logs (appointment_id, action, reason)
    VALUES (p_appointment_id, 'rescheduled', COALESCE(p_reason, 'Moved to new slot'));
  ELSE
    RETURN jsonb_build_object('success', false, 'error_code', 'INVALID_MODE', 'error_message', 'Unsupported reschedule mode or missing target time.');
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'appointment_id', p_appointment_id,
    'mode', v_norm_mode,
    'shifted_count', v_shifted_count,
    'new_time', v_target_time,
    'new_slot', CASE WHEN v_target_time IS NOT NULL THEN to_char(v_target_time AT TIME ZONE 'Asia/Kolkata', 'hh12:mi AM') ELSE NULL END
  );
END;
$func$;

-- ----------------------------------------------------------------------------
-- 5. GRANTS & SCHEMA RELOAD
-- ----------------------------------------------------------------------------
GRANT EXECUTE ON FUNCTION public.get_doctor_available_slots(uuid, date) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.confirm_whatsapp_booking(uuid, text, text, timestamptz, integer, text, text, uuid, text) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.reschedule_appointment_advanced(uuid, text, uuid, integer, uuid, boolean, timestamptz, text) TO anon, authenticated, service_role;

NOTIFY pgrst, 'reload schema';
