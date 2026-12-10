-- ============================================================================
-- GLIDEBAY HEALTHSYNC: 8-TAB CLINIC & BRANCH-WISE SETTINGS ENGINE
-- Supports:
--   1. Clinic Admin PIN (can view/switch/edit ALL branches + add branches)
--   2. Branch PIN / Gateway PIN (can view/edit their own branch)
--   3. Branch-wise storage across ALL 8 tabs (with global app_config fallback)
-- ============================================================================

-- 0. Drop any conflicting overloads before recreating canonical RPCs
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT oid::regprocedure AS func_sig
    FROM pg_proc
    WHERE proname IN (
      'get_clinic_settings_unified',
      'save_clinic_settings_unified',
      'save_prescription_layout',
      'admin_add_new_branch',
      'reset_branch_settings_to_defaults'
    )
      AND pronamespace = 'public'::regnamespace
  LOOP
    EXECUTE 'DROP FUNCTION ' || r.func_sig || ' CASCADE;';
  END LOOP;
END $$;

-- ----------------------------------------------------------------------------
-- 1. READ ALL 8 TABS (CLINIC + BRANCH-WISE): public.get_clinic_settings_unified
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_clinic_settings_unified(
  p_clinic_id   text,
  p_admin_pin   text,
  p_location_id text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $func$
#variable_conflict use_column
DECLARE
  v_is_admin boolean := false;
  v_pin_location_id text := NULL;
  v_is_branch_authorized boolean := false;
  v_clinic JSONB := '{}'::jsonb;
  v_selected_branch JSONB := '{}'::jsonb;
  v_all_branches JSONB := '[]'::jsonb;
  v_app_cfg JSONB := '{}'::jsonb;
  v_rx_layout JSONB := '{}'::jsonb;
  v_target_loc_id text;
BEGIN
  IF p_clinic_id IS NULL OR trim(p_clinic_id) = '' THEN
    RETURN jsonb_build_object('success', false, 'error_code', 'INVALID_CLINIC_ID', 'error_message', 'Clinic ID is required.');
  END IF;

  IF p_admin_pin IS NULL OR trim(p_admin_pin) = '' THEN
    RETURN jsonb_build_object('success', false, 'error_code', 'MISSING_PIN', 'error_message', 'PIN is required.');
  END IF;

  SELECT (
    EXISTS (
      SELECT 1 FROM public.access_pins
      WHERE pin = trim(p_admin_pin)
        AND clinic_id::text = p_clinic_id
        AND location_id IS NULL
        AND doctor_id IS NULL
        AND is_active = true
    )
    OR EXISTS (
      SELECT 1 FROM public.doctors d
      WHERE d.clinic_id::text = p_clinic_id
        AND COALESCE(d.is_admin_doctor, false) = true
        AND COALESCE(d.is_active, true) = true
        AND (d.is_deleted IS NULL OR d.is_deleted = false)
        AND d.pin_code = trim(p_admin_pin)
    )
  ) INTO v_is_admin;

  IF NOT v_is_admin THEN
    SELECT ap.location_id::text INTO v_pin_location_id
    FROM public.access_pins ap
    WHERE ap.pin = trim(p_admin_pin)
      AND ap.clinic_id::text = p_clinic_id
      AND ap.location_id IS NOT NULL
      AND ap.doctor_id IS NULL
      AND ap.is_active = true
    LIMIT 1;

    IF v_pin_location_id IS NULL THEN
      SELECT loc.id::text INTO v_pin_location_id
      FROM public.clinic_locations loc
      WHERE loc.clinic_id::text = p_clinic_id
        AND loc.is_active = true
        AND loc.gateway_pin = trim(p_admin_pin)
        AND (p_location_id IS NULL OR trim(p_location_id) = '' OR loc.id::text = trim(p_location_id))
      LIMIT 1;
    END IF;

    v_is_branch_authorized := (v_pin_location_id IS NOT NULL);
  END IF;

  IF NOT v_is_admin AND NOT v_is_branch_authorized THEN
    RETURN jsonb_build_object(
      'success', false,
      'error_code', 'ACCESS_DENIED',
      'error_message', 'Access Denied: Invalid Admin or Branch PIN.'
    );
  END IF;

  IF v_is_admin THEN
    IF p_location_id IS NOT NULL AND trim(p_location_id) <> '' THEN
      v_target_loc_id := trim(p_location_id);
    ELSE
      SELECT id::text INTO v_target_loc_id
      FROM public.clinic_locations
      WHERE is_active = true AND clinic_id::text = p_clinic_id
      ORDER BY is_primary DESC, branch_name ASC
      LIMIT 1;
    END IF;
  ELSE
    v_target_loc_id := v_pin_location_id;
  END IF;

  SELECT jsonb_build_object(
    'id', c.id,
    'name', c.name,
    'phone', c.phone,
    'email', c.email,
    'address', c.address,
    'logo_url', c.logo_url
  ) INTO v_clinic
  FROM public.clinics c
  WHERE c.id::text = p_clinic_id
  LIMIT 1;

  SELECT jsonb_build_object(
    'id', loc.id,
    'branch_name', loc.branch_name,
    'branch_code', loc.branch_code,
    'phone', loc.phone,
    'address', loc.address,
    'landmark', loc.landmark,
    'map_link', loc.map_link,
    'logo_url', loc.logo_url,
    'daily_quota', COALESCE(loc.daily_quota, 40),
    'slot_duration_mins', COALESCE(loc.slot_duration_mins, 15),
    'welcome_message', loc.welcome_message,
    'rx_header_text', loc.rx_header_text,
    'rx_footer_text', loc.rx_footer_text,
    'gateway_pin', loc.gateway_pin,
    'booking_url', loc.booking_url,
    'whatsapp_phone_number_id', loc.whatsapp_phone_number_id,
    'whatsapp_waba_id', loc.whatsapp_waba_id,
    'is_primary', COALESCE(loc.is_primary, false),
    'is_active', loc.is_active
  ) INTO v_selected_branch
  FROM public.clinic_locations loc
  WHERE loc.id::text = v_target_loc_id
    AND loc.clinic_id::text = p_clinic_id
  LIMIT 1;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', loc.id,
        'branch_name', loc.branch_name,
        'branch_code', loc.branch_code,
        'phone', loc.phone,
        'address', loc.address,
        'daily_quota', COALESCE(loc.daily_quota, 40),
        'slot_duration_mins', COALESCE(loc.slot_duration_mins, 15),
        'gateway_pin', loc.gateway_pin,
        'booking_url', loc.booking_url,
        'is_primary', COALESCE(loc.is_primary, false)
      ) ORDER BY loc.is_primary DESC, loc.branch_name ASC
    ),
    '[]'::jsonb
  ) INTO v_all_branches
  FROM public.clinic_locations loc
  WHERE loc.is_active = true
    AND loc.clinic_id::text = p_clinic_id
    AND (v_is_admin OR loc.id::text = v_target_loc_id);

  IF to_regclass('public.app_config') IS NOT NULL THEN
    WITH keys AS (
      SELECT unnest(ARRAY[
        'allow_quota_override',
        'auto_move_unattended',
        'max_advance_booking_days',
        'booking_link_ttl_hours',
        'auto_deduct_inventory',
        'pharmacy_low_stock_threshold',
        'require_doctor_pin_overlay',
        'pin_autolock_timeout_mins',
        'clinic_logo_url'
      ]) AS k
    )
    SELECT COALESCE(
      jsonb_object_agg(
        keys.k,
        COALESCE(
          (SELECT value FROM public.app_config WHERE key = keys.k || '::' || v_target_loc_id LIMIT 1),
          (SELECT value FROM public.app_config WHERE key = keys.k LIMIT 1)
        )
      ) FILTER (
        WHERE COALESCE(
          (SELECT value FROM public.app_config WHERE key = keys.k || '::' || v_target_loc_id LIMIT 1),
          (SELECT value FROM public.app_config WHERE key = keys.k LIMIT 1)
        ) IS NOT NULL
      ),
      '{}'::jsonb
    )
    INTO v_app_cfg
    FROM keys;
  END IF;

  IF v_target_loc_id IS NOT NULL AND to_regclass('public.app_config') IS NOT NULL THEN
    SELECT COALESCE((value)::jsonb, '{}'::jsonb) INTO v_rx_layout
    FROM public.app_config
    WHERE key = 'rx_layout_' || v_target_loc_id;
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'is_admin', v_is_admin,
    'selected_location_id', v_target_loc_id,
    'clinic', COALESCE(v_clinic, '{}'::jsonb),
    'branch', COALESCE(v_selected_branch, '{}'::jsonb),
    'branches', v_all_branches,
    'app_config', v_app_cfg,
    'prescription_layout', COALESCE(v_rx_layout, '{}'::jsonb)
  );
END;
$func$;

-- ----------------------------------------------------------------------------
-- 2. SAVE SETTINGS BRANCH-WISE WITH VALIDATION
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.save_clinic_settings_unified(
  p_clinic_id                 text,
  p_admin_pin                 text,
  p_location_id               text,
  p_clinic_name               text DEFAULT NULL,
  p_clinic_phone              text DEFAULT NULL,
  p_clinic_address            text DEFAULT NULL,
  p_clinic_logo_url           text DEFAULT NULL,
  p_prescription_footer       text DEFAULT NULL,
  p_branch_name               text DEFAULT NULL,
  p_branch_phone              text DEFAULT NULL,
  p_branch_address            text DEFAULT NULL,
  p_branch_landmark           text DEFAULT NULL,
  p_branch_map_link           text DEFAULT NULL,
  p_daily_quota               integer DEFAULT NULL,
  p_slot_duration_mins        integer DEFAULT NULL,
  p_allow_quota_override      text DEFAULT NULL,
  p_auto_move_unattended      text DEFAULT NULL,
  p_welcome_message           text DEFAULT NULL,
  p_whatsapp_phone_number_id  text DEFAULT NULL,
  p_whatsapp_waba_id          text DEFAULT NULL,
  p_max_advance_days          text DEFAULT NULL,
  p_booking_ttl_hours         text DEFAULT NULL,
  p_auto_deduct_inventory     text DEFAULT NULL,
  p_low_stock_threshold       text DEFAULT NULL,
  p_gateway_pin               text DEFAULT NULL,
  p_require_doctor_pin        text DEFAULT NULL,
  p_pin_autolock_mins         text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $func$
#variable_conflict use_column
DECLARE
  v_is_admin boolean := false;
  v_is_branch_authorized boolean := false;
  v_clean_phone text;
  v_clean_branch_phone text;
  v_clean_pin text;
BEGIN
  IF p_admin_pin IS NULL OR trim(p_admin_pin) = '' THEN
    RETURN jsonb_build_object('success', false, 'error_code', 'MISSING_PIN', 'error_message', 'PIN is required to save changes.');
  END IF;

  IF p_location_id IS NULL OR trim(p_location_id) = '' THEN
    RETURN jsonb_build_object('success', false, 'error_code', 'MISSING_BRANCH', 'error_message', 'A target branch location must be selected.');
  END IF;

  SELECT (
    EXISTS (
      SELECT 1 FROM public.access_pins
      WHERE pin = trim(p_admin_pin)
        AND clinic_id::text = p_clinic_id
        AND location_id IS NULL
        AND doctor_id IS NULL
        AND is_active = true
    )
    OR EXISTS (
      SELECT 1 FROM public.doctors d
      WHERE d.clinic_id::text = p_clinic_id
        AND COALESCE(d.is_admin_doctor, false) = true
        AND COALESCE(d.is_active, true) = true
        AND (d.is_deleted IS NULL OR d.is_deleted = false)
        AND d.pin_code = trim(p_admin_pin)
    )
  ) INTO v_is_admin;

  IF NOT v_is_admin THEN
    SELECT (
      EXISTS (
        SELECT 1 FROM public.access_pins
        WHERE pin = trim(p_admin_pin)
          AND clinic_id::text = p_clinic_id
          AND location_id::text = trim(p_location_id)
          AND doctor_id IS NULL
          AND is_active = true
      )
      OR EXISTS (
        SELECT 1 FROM public.clinic_locations
        WHERE id::text = trim(p_location_id)
          AND clinic_id::text = p_clinic_id
          AND gateway_pin = trim(p_admin_pin)
          AND is_active = true
      )
    ) INTO v_is_branch_authorized;
  END IF;

  IF NOT v_is_admin AND NOT v_is_branch_authorized THEN
    RETURN jsonb_build_object('success', false, 'error_code', 'ACCESS_DENIED', 'error_message', 'Unauthorized: Invalid Admin or Branch PIN for this branch.');
  END IF;

  IF p_clinic_name IS NOT NULL AND length(trim(p_clinic_name)) < 2 THEN
    RETURN jsonb_build_object('success', false, 'error_code', 'INVALID_CLINIC_NAME', 'error_message', 'Clinic name must be at least 2 characters long.');
  END IF;

  IF p_clinic_phone IS NOT NULL AND trim(p_clinic_phone) <> '' THEN
    v_clean_phone := regexp_replace(trim(p_clinic_phone), '[^0-9]', '', 'g');
    IF length(v_clean_phone) < 10 THEN
      RETURN jsonb_build_object('success', false, 'error_code', 'INVALID_PHONE', 'error_message', 'Clinic contact number must contain at least 10 valid digits.');
    END IF;
  END IF;

  IF p_branch_phone IS NOT NULL AND trim(p_branch_phone) <> '' THEN
    v_clean_branch_phone := regexp_replace(trim(p_branch_phone), '[^0-9]', '', 'g');
    IF length(v_clean_branch_phone) < 10 THEN
      RETURN jsonb_build_object('success', false, 'error_code', 'INVALID_BRANCH_PHONE', 'error_message', 'Branch phone number must contain at least 10 valid digits.');
    END IF;
  END IF;

  IF p_daily_quota IS NOT NULL AND (p_daily_quota < 1 OR p_daily_quota > 500) THEN
    RETURN jsonb_build_object('success', false, 'error_code', 'INVALID_QUOTA', 'error_message', 'Daily consultation quota must be between 1 and 500 patients per day.');
  END IF;

  IF p_slot_duration_mins IS NOT NULL AND (p_slot_duration_mins < 5 OR p_slot_duration_mins > 120) THEN
    RETURN jsonb_build_object('success', false, 'error_code', 'INVALID_SLOT_DURATION', 'error_message', 'Consultation slot duration must be between 5 and 120 minutes.');
  END IF;

  IF p_allow_quota_override IS NOT NULL AND lower(trim(p_allow_quota_override)) NOT IN ('true', 'false') THEN
    RETURN jsonb_build_object('success', false, 'error_code', 'INVALID_OVERRIDE_VAL', 'error_message', 'Emergency quota override must be true or false.');
  END IF;

  IF p_auto_move_unattended IS NOT NULL AND lower(trim(p_auto_move_unattended)) NOT IN ('true', 'false') THEN
    RETURN jsonb_build_object('success', false, 'error_code', 'INVALID_AUTO_MOVE_VAL', 'error_message', 'Auto-move unattended setting must be true or false.');
  END IF;

  IF p_max_advance_days IS NOT NULL AND trim(p_max_advance_days) <> '' THEN
    IF (p_max_advance_days::int < 1 OR p_max_advance_days::int > 90) THEN
      RETURN jsonb_build_object('success', false, 'error_code', 'INVALID_ADVANCE_DAYS', 'error_message', 'Advance booking days must be between 1 and 90 days.');
    END IF;
  END IF;

  IF p_booking_ttl_hours IS NOT NULL AND trim(p_booking_ttl_hours) <> '' THEN
    IF (p_booking_ttl_hours::int < 1 OR p_booking_ttl_hours::int > 48) THEN
      RETURN jsonb_build_object('success', false, 'error_code', 'INVALID_TTL_HOURS', 'error_message', 'Booking link expiration TTL must be between 1 and 48 hours.');
    END IF;
  END IF;

  IF p_low_stock_threshold IS NOT NULL AND trim(p_low_stock_threshold) <> '' AND (p_low_stock_threshold::int < 0 OR p_low_stock_threshold::int > 10000) THEN
    RETURN jsonb_build_object('success', false, 'error_code', 'INVALID_STOCK_THRESHOLD', 'error_message', 'Low-stock threshold must be a positive integer.');
  END IF;

  IF p_gateway_pin IS NOT NULL AND trim(p_gateway_pin) <> '' THEN
    v_clean_pin := trim(p_gateway_pin);
    IF length(v_clean_pin) < 4 OR length(v_clean_pin) > 8 THEN
      RETURN jsonb_build_object('success', false, 'error_code', 'INVALID_GATEWAY_PIN', 'error_message', 'Branch Gateway PIN must be between 4 and 8 characters.');
    END IF;
  END IF;

  IF p_pin_autolock_mins IS NOT NULL AND trim(p_pin_autolock_mins) <> '' THEN
    IF lower(trim(p_pin_autolock_mins)) <> 'never' AND (p_pin_autolock_mins::int < 0 OR p_pin_autolock_mins::int > 60) THEN
      RETURN jsonb_build_object('success', false, 'error_code', 'INVALID_AUTOLOCK_TIME', 'error_message', 'Auto-lock timeout must be 0 (Never) or between 1 and 60 minutes.');
    END IF;
  END IF;

  IF v_is_admin THEN
    UPDATE public.clinics
    SET
      name       = COALESCE(NULLIF(trim(p_clinic_name), ''), name),
      phone      = COALESCE(NULLIF(trim(p_clinic_phone), ''), phone),
      address    = COALESCE(NULLIF(trim(p_clinic_address), ''), address),
      logo_url   = COALESCE(NULLIF(trim(p_clinic_logo_url), ''), logo_url),
      updated_at = now()
    WHERE id::text = p_clinic_id;

    IF p_clinic_logo_url IS NOT NULL THEN
      INSERT INTO public.app_config (key, value, updated_at) VALUES ('clinic_logo_url', trim(p_clinic_logo_url), now())
      ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now();
    END IF;
  END IF;

  IF p_allow_quota_override IS NOT NULL THEN
    INSERT INTO public.app_config (key, value, updated_at) VALUES ('allow_quota_override::' || p_location_id, lower(trim(p_allow_quota_override)), now())
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now();
  END IF;

  IF p_auto_move_unattended IS NOT NULL THEN
    INSERT INTO public.app_config (key, value, updated_at) VALUES ('auto_move_unattended::' || p_location_id, lower(trim(p_auto_move_unattended)), now())
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now();
  END IF;

  IF p_max_advance_days IS NOT NULL AND trim(p_max_advance_days) <> '' THEN
    INSERT INTO public.app_config (key, value, updated_at) VALUES ('max_advance_booking_days::' || p_location_id, trim(p_max_advance_days), now())
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now();
  END IF;

  IF p_booking_ttl_hours IS NOT NULL AND trim(p_booking_ttl_hours) <> '' THEN
    INSERT INTO public.app_config (key, value, updated_at) VALUES ('booking_link_ttl_hours::' || p_location_id, trim(p_booking_ttl_hours), now())
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now();
  END IF;

  IF p_auto_deduct_inventory IS NOT NULL THEN
    INSERT INTO public.app_config (key, value, updated_at) VALUES ('auto_deduct_inventory::' || p_location_id, lower(trim(p_auto_deduct_inventory)), now())
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now();
  END IF;

  IF p_low_stock_threshold IS NOT NULL AND trim(p_low_stock_threshold) <> '' THEN
    INSERT INTO public.app_config (key, value, updated_at) VALUES ('pharmacy_low_stock_threshold::' || p_location_id, trim(p_low_stock_threshold), now())
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now();
  END IF;

  IF p_require_doctor_pin IS NOT NULL THEN
    INSERT INTO public.app_config (key, value, updated_at) VALUES ('require_doctor_pin_overlay::' || p_location_id, lower(trim(p_require_doctor_pin)), now())
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now();
  END IF;

  IF p_pin_autolock_mins IS NOT NULL AND trim(p_pin_autolock_mins) <> '' THEN
    INSERT INTO public.app_config (key, value, updated_at) VALUES ('pin_autolock_timeout_mins::' || p_location_id, trim(p_pin_autolock_mins), now())
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now();
  END IF;

  UPDATE public.clinic_locations
  SET
    branch_name              = COALESCE(NULLIF(trim(p_branch_name), ''), branch_name),
    phone                    = COALESCE(NULLIF(trim(p_branch_phone), ''), phone),
    address                  = COALESCE(NULLIF(trim(p_branch_address), ''), address),
    landmark                 = COALESCE(trim(p_branch_landmark), landmark),
    map_link                 = COALESCE(trim(p_branch_map_link), map_link),
    daily_quota              = COALESCE(p_daily_quota, daily_quota),
    slot_duration_mins       = COALESCE(p_slot_duration_mins, slot_duration_mins),
    welcome_message          = COALESCE(trim(p_welcome_message), welcome_message),
    rx_footer_text           = COALESCE(trim(p_prescription_footer), rx_footer_text),
    gateway_pin              = COALESCE(NULLIF(trim(p_gateway_pin), ''), gateway_pin),
    whatsapp_phone_number_id = COALESCE(trim(p_whatsapp_phone_number_id), whatsapp_phone_number_id),
    whatsapp_waba_id         = COALESCE(trim(p_whatsapp_waba_id), whatsapp_waba_id),
    updated_at               = now()
  WHERE id::text = p_location_id
    AND clinic_id::text = p_clinic_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'success', false,
      'error_code', 'BRANCH_NOT_FOUND',
      'error_message', 'Target branch does not exist or does not belong to your clinic.'
    );
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'message', 'Settings saved for branch ' || p_location_id,
    'location_id', p_location_id
  );
END;
$func$;

-- ----------------------------------------------------------------------------
-- 3. CALIBRATE PRESCRIPTION LAYOUT (ADMIN OR BRANCH PIN)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.save_prescription_layout(
  p_clinic_id              text,
  p_admin_pin              text,
  p_location_id            text,
  p_enable_template        boolean DEFAULT true,
  p_print_background       boolean DEFAULT true,
  p_pad_image_url          text DEFAULT NULL,
  p_field_coordinates_json jsonb DEFAULT '{}'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $func$
#variable_conflict use_column
DECLARE
  v_authorized boolean := false;
BEGIN
  IF p_location_id IS NULL OR trim(p_location_id) = '' THEN
    RETURN jsonb_build_object('success', false, 'error_code', 'MISSING_BRANCH', 'error_message', 'Branch location ID is required.');
  END IF;

  SELECT (
    EXISTS (
      SELECT 1 FROM public.access_pins
      WHERE pin = trim(p_admin_pin)
        AND clinic_id::text = p_clinic_id
        AND (location_id IS NULL OR location_id::text = trim(p_location_id))
        AND doctor_id IS NULL
        AND is_active = true
    )
    OR EXISTS (
      SELECT 1 FROM public.clinic_locations
      WHERE id::text = trim(p_location_id)
        AND clinic_id::text = p_clinic_id
        AND gateway_pin = trim(p_admin_pin)
        AND is_active = true
    )
  ) INTO v_authorized;

  IF NOT v_authorized THEN
    RETURN jsonb_build_object('success', false, 'error_code', 'ACCESS_DENIED', 'error_message', 'Only Admin or Branch Manager can calibrate prescription pads.');
  END IF;

  IF jsonb_typeof(p_field_coordinates_json) <> 'object' THEN
    RETURN jsonb_build_object('success', false, 'error_code', 'INVALID_COORDINATES_JSON', 'error_message', 'Coordinates must be a valid JSON object.');
  END IF;

  INSERT INTO public.app_config (key, value, description, updated_at)
  VALUES (
    'rx_layout_' || p_location_id,
    jsonb_build_object(
      'location_id', p_location_id,
      'enable_template', COALESCE(p_enable_template, true),
      'print_background', COALESCE(p_print_background, true),
      'pad_image_url', p_pad_image_url,
      'coordinates', p_field_coordinates_json
    )::text,
    'Custom Prescription Pad Calibrator Coordinates for branch ' || p_location_id,
    now()
  )
  ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now();

  RETURN jsonb_build_object('success', true, 'location_id', p_location_id);
END;
$func$;

-- ----------------------------------------------------------------------------
-- 4. ADD NEW BRANCH (CLINIC ADMIN ONLY)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_add_new_branch(
  p_clinic_id         text,
  p_admin_pin         text,
  p_branch_name       text,
  p_phone             text,
  p_address           text,
  p_landmark          text DEFAULT NULL,
  p_branch_code       text DEFAULT NULL,
  p_gateway_pin       text DEFAULT '1234',
  p_daily_quota       integer DEFAULT 40,
  p_slot_duration     integer DEFAULT 15
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $func$
#variable_conflict use_column
DECLARE
  v_is_admin boolean := false;
  v_new_loc_id text;
  v_slug text;
  v_clean_phone text;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM public.access_pins
    WHERE pin = trim(p_admin_pin) AND clinic_id::text = p_clinic_id AND location_id IS NULL AND doctor_id IS NULL AND is_active = true
  ) INTO v_is_admin;

  IF NOT v_is_admin THEN
    RETURN jsonb_build_object('success', false, 'error_code', 'ACCESS_DENIED', 'error_message', 'Only Clinic Admin can add new branches.');
  END IF;

  IF p_branch_name IS NULL OR length(trim(p_branch_name)) < 3 THEN
    RETURN jsonb_build_object('success', false, 'error_code', 'INVALID_BRANCH_NAME', 'error_message', 'Branch name must be at least 3 characters long.');
  END IF;

  IF p_address IS NULL OR length(trim(p_address)) < 5 THEN
    RETURN jsonb_build_object('success', false, 'error_code', 'INVALID_ADDRESS', 'error_message', 'Branch address must be at least 5 characters long.');
  END IF;

  v_clean_phone := regexp_replace(trim(p_phone), '[^0-9]', '', 'g');
  IF length(v_clean_phone) < 10 THEN
    RETURN jsonb_build_object('success', false, 'error_code', 'INVALID_PHONE', 'error_message', 'Branch phone number must contain at least 10 valid digits.');
  END IF;

  IF p_daily_quota < 1 OR p_daily_quota > 500 THEN
    RETURN jsonb_build_object('success', false, 'error_code', 'INVALID_QUOTA', 'error_message', 'Daily quota must be between 1 and 500.');
  END IF;

  IF p_slot_duration < 5 OR p_slot_duration > 120 THEN
    RETURN jsonb_build_object('success', false, 'error_code', 'INVALID_SLOT_DURATION', 'error_message', 'Slot duration must be between 5 and 120 minutes.');
  END IF;

  v_new_loc_id := 'loc-' || substr(md5(random()::text), 1, 10);
  v_slug := lower(regexp_replace(trim(p_branch_name), '[^a-zA-Z0-9]+', '-', 'g'));

  INSERT INTO public.clinic_locations (
    id, clinic_id, branch_name, branch_code, phone, address, landmark,
    gateway_pin, daily_quota, slot_duration_mins, branch_slug,
    booking_url, is_active, is_primary
  ) VALUES (
    v_new_loc_id, p_clinic_id::uuid, trim(p_branch_name), p_branch_code,
    trim(p_phone), trim(p_address), trim(p_landmark), COALESCE(trim(p_gateway_pin), '1234'),
    p_daily_quota, p_slot_duration, v_slug, '/' || v_slug || '/booking', true, false
  );

  RETURN jsonb_build_object(
    'success', true,
    'message', 'New branch created successfully.',
    'location_id', v_new_loc_id,
    'branch_name', trim(p_branch_name)
  );
END;
$func$;

-- ----------------------------------------------------------------------------
-- 5. RESET BRANCH DEFAULTS (ADMIN OR BRANCH PIN)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.reset_branch_settings_to_defaults(
  p_clinic_id   text,
  p_admin_pin   text,
  p_location_id text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $func$
#variable_conflict use_column
DECLARE
  v_authorized boolean := false;
BEGIN
  IF p_location_id IS NULL OR trim(p_location_id) = '' THEN
    RETURN jsonb_build_object('success', false, 'error_code', 'MISSING_BRANCH', 'error_message', 'Branch location ID is required.');
  END IF;

  SELECT (
    EXISTS (
      SELECT 1 FROM public.access_pins
      WHERE pin = trim(p_admin_pin)
        AND clinic_id::text = p_clinic_id
        AND (location_id IS NULL OR location_id::text = trim(p_location_id))
        AND doctor_id IS NULL
        AND is_active = true
    )
    OR EXISTS (
      SELECT 1 FROM public.clinic_locations
      WHERE id::text = trim(p_location_id)
        AND clinic_id::text = p_clinic_id
        AND gateway_pin = trim(p_admin_pin)
        AND is_active = true
    )
  ) INTO v_authorized;

  IF NOT v_authorized THEN
    RETURN jsonb_build_object('success', false, 'error_code', 'ACCESS_DENIED', 'error_message', 'Only Admin or Branch Manager can reset defaults.');
  END IF;

  UPDATE public.clinic_locations
  SET
    daily_quota        = 40,
    slot_duration_mins = 15,
    welcome_message    = 'Welcome to HealthSync! We are here to assist with your appointment.',
    rx_footer_text     = 'Take medicines as directed. Emergency casualty open 24x7. Valid for 7 days.',
    updated_at         = now()
  WHERE id::text = p_location_id
    AND clinic_id::text = p_clinic_id;

  DELETE FROM public.app_config
  WHERE key LIKE '%::' || p_location_id;

  RETURN jsonb_build_object(
    'success', true,
    'message', 'Default operational parameters restored for branch ' || p_location_id
  );
END;
$func$;

-- ----------------------------------------------------------------------------
-- 6. PERMISSIONS
-- ----------------------------------------------------------------------------
GRANT EXECUTE ON FUNCTION public.get_clinic_settings_unified(text, text, text) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.save_clinic_settings_unified(text, text, text, text, text, text, text, text, text, text, text, text, text, integer, integer, text, text, text, text, text, text, text, text, text, text, text, text) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.save_prescription_layout(text, text, text, boolean, boolean, text, jsonb) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_add_new_branch(text, text, text, text, text, text, text, text, integer, integer) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.reset_branch_settings_to_defaults(text, text, text) TO anon, authenticated, service_role;
