-- ============================================================================
-- QUEUE LOGISTICS ENGINE (Branch-Scoped)
-- Connects all 4 Settings -> Queue Logistics options:
--   1. queue_sort_order / queue_sorting_rule ('scheduled_time' | 'arrival_order' | 'vip_first')
--   2. late_grace_period_mins / late_arrival_tolerance_mins (5, 10, 15, 30)
--   3. auto_move_unattended (true | false)
--   4. max_advance_booking_days (already wired in booking & WhatsApp)
-- Safe to run multiple times (idempotent).
-- ============================================================================

-- 1. Get Doctor Queue sorted by branch setting + late flag
CREATE OR REPLACE FUNCTION public.get_sorted_doctor_queue(
  p_doctor_id uuid,
  p_location_id text DEFAULT NULL,
  p_date date DEFAULT ((now() AT TIME ZONE 'Asia/Kolkata')::date)
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
SET timezone = 'Asia/Kolkata'
AS $$
DECLARE
  v_sort_rule text := 'scheduled_time';
  v_grace_mins integer := 15;
  v_items jsonb := '[]'::jsonb;
BEGIN
  -- Read branch-scoped sort rule (supports both key names)
  SELECT COALESCE(
    (SELECT value FROM public.app_config WHERE p_location_id IS NOT NULL AND key = 'queue_sort_order::' || p_location_id LIMIT 1),
    (SELECT value FROM public.app_config WHERE p_location_id IS NOT NULL AND key = 'queue_sorting_rule::' || p_location_id LIMIT 1),
    (SELECT value FROM public.app_config WHERE key = 'queue_sort_order' LIMIT 1),
    (SELECT value FROM public.app_config WHERE key = 'queue_sorting_rule' LIMIT 1),
    'scheduled_time'
  ) INTO v_sort_rule;

  -- Read branch-scoped late arrival tolerance period
  SELECT COALESCE(
    (SELECT CASE WHEN value ~ '^\d+$' THEN value::int ELSE NULL END FROM public.app_config WHERE p_location_id IS NOT NULL AND key = 'late_grace_period_mins::' || p_location_id LIMIT 1),
    (SELECT CASE WHEN value ~ '^\d+$' THEN value::int ELSE NULL END FROM public.app_config WHERE p_location_id IS NOT NULL AND key = 'late_arrival_tolerance_mins::' || p_location_id LIMIT 1),
    (SELECT CASE WHEN value ~ '^\d+$' THEN value::int ELSE NULL END FROM public.app_config WHERE key = 'late_grace_period_mins' LIMIT 1),
    (SELECT CASE WHEN value ~ '^\d+$' THEN value::int ELSE NULL END FROM public.app_config WHERE key = 'late_arrival_tolerance_mins' LIMIT 1),
    15
  ) INTO v_grace_mins;

  SELECT COALESCE(
    jsonb_agg(row_to_json(q)),
    '[]'::jsonb
  )
  INTO v_items
  FROM (
    SELECT
      a.id,
      a.patient_id,
      p.full_name AS patient_name,
      p.phone_number,
      a.doctor_id,
      a.location_id,
      a.scheduled_time,
      a.queue_token_no,
      format('P%s', LPAD(COALESCE(a.queue_token_no, 0)::text, 3, '0')) AS token_display,
      a.status,
      a.priority,
      a.visit_type,
      a.created_at,
      (
        LOWER(COALESCE(a.status, '')) IN ('waiting', 'scheduled', 'confirmed')
        AND a.scheduled_time + make_interval(mins => v_grace_mins) < now()
      ) AS is_late
    FROM public.appointments a
    LEFT JOIN public.patients p ON p.id = a.patient_id
    WHERE a.doctor_id = p_doctor_id
      AND (p_location_id IS NULL OR a.location_id::text = p_location_id)
      AND (a.scheduled_time AT TIME ZONE 'Asia/Kolkata')::date = p_date
      AND LOWER(COALESCE(a.status, '')) IN ('waiting', 'scheduled', 'confirmed', 'in consultation', 'in_consultation')
    ORDER BY
      CASE
        WHEN LOWER(v_sort_rule) = 'arrival_order' THEN 0
        WHEN LOWER(COALESCE(a.priority, 'Normal')) IN ('urgent', 'vip', 'emergency') THEN 0
        ELSE 1
      END ASC,
      CASE WHEN LOWER(v_sort_rule) = 'arrival_order' THEN a.created_at ELSE NULL END ASC,
      CASE WHEN LOWER(v_sort_rule) = 'vip_first' THEN COALESCE(a.queue_token_no, 9999) ELSE NULL END ASC,
      a.scheduled_time ASC,
      COALESCE(a.queue_token_no, 9999) ASC
  ) q;

  RETURN jsonb_build_object(
    'success', true,
    'sort_rule', v_sort_rule,
    'late_grace_period_mins', v_grace_mins,
    'items', v_items
  );
END;
$$;

-- 2. Auto-move unattended late patients when auto_move_unattended = true
CREATE OR REPLACE FUNCTION public.process_late_arrivals_and_unattended(
  p_location_id text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
SET timezone = 'Asia/Kolkata'
AS $$
DECLARE
  v_auto_move boolean := false;
  v_grace_mins integer := 15;
  v_moved_count integer := 0;
  v_today date := (now() AT TIME ZONE 'Asia/Kolkata')::date;
  v_last_slot timestamptz;
BEGIN
  SELECT COALESCE(
    (SELECT LOWER(value) = 'true' FROM public.app_config WHERE p_location_id IS NOT NULL AND key = 'auto_move_unattended::' || p_location_id LIMIT 1),
    (SELECT LOWER(value) = 'true' FROM public.app_config WHERE key = 'auto_move_unattended' LIMIT 1),
    false
  ) INTO v_auto_move;

  IF NOT v_auto_move THEN
    RETURN jsonb_build_object('success', true, 'auto_move_enabled', false, 'moved_count', 0);
  END IF;

  SELECT COALESCE(
    (SELECT CASE WHEN value ~ '^\d+$' THEN value::int ELSE NULL END FROM public.app_config WHERE p_location_id IS NOT NULL AND key = 'late_grace_period_mins::' || p_location_id LIMIT 1),
    (SELECT CASE WHEN value ~ '^\d+$' THEN value::int ELSE NULL END FROM public.app_config WHERE p_location_id IS NOT NULL AND key = 'late_arrival_tolerance_mins::' || p_location_id LIMIT 1),
    (SELECT CASE WHEN value ~ '^\d+$' THEN value::int ELSE NULL END FROM public.app_config WHERE key = 'late_grace_period_mins' LIMIT 1),
    (SELECT CASE WHEN value ~ '^\d+$' THEN value::int ELSE NULL END FROM public.app_config WHERE key = 'late_arrival_tolerance_mins' LIMIT 1),
    15
  ) INTO v_grace_mins;

  SELECT COALESCE(MAX(scheduled_time), now())
  INTO v_last_slot
  FROM public.appointments
  WHERE (p_location_id IS NULL OR location_id::text = p_location_id)
    AND (scheduled_time AT TIME ZONE 'Asia/Kolkata')::date = v_today
    AND LOWER(COALESCE(status, '')) IN ('waiting', 'scheduled', 'confirmed');

  UPDATE public.appointments
  SET
    scheduled_time = GREATEST(date_trunc('minute', now()), v_last_slot) + interval '15 minutes',
    reschedule_reason = 'Auto-reordered: Late beyond ' || v_grace_mins || ' min grace period',
    updated_at = now()
  WHERE (p_location_id IS NULL OR location_id::text = p_location_id)
    AND (scheduled_time AT TIME ZONE 'Asia/Kolkata')::date = v_today
    AND LOWER(COALESCE(status, '')) IN ('waiting', 'scheduled', 'confirmed')
    AND LOWER(COALESCE(priority, 'Normal')) NOT IN ('urgent', 'vip', 'emergency')
    AND scheduled_time + make_interval(mins => v_grace_mins) < now()
    AND COALESCE(reschedule_reason, '') NOT LIKE 'Auto-reordered:%';

  GET DIAGNOSTICS v_moved_count = ROW_COUNT;

  RETURN jsonb_build_object(
    'success', true,
    'auto_move_enabled', true,
    'late_grace_period_mins', v_grace_mins,
    'moved_count', v_moved_count
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_sorted_doctor_queue(uuid, text, date) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.process_late_arrivals_and_unattended(text) TO anon, authenticated, service_role;

NOTIFY pgrst, 'reload schema';
