-- ============================================================================
-- CLINIC GATEWAY PRESET RESOLUTION (Option B Multi-Tenant + Env Preset)
-- Resolves a single clinic and its active branches by clinic slug or ID
-- without exposing a public list of all customer clinics on the login screen.
-- Safe to run multiple times (idempotent).
-- ============================================================================

-- 1. Ensure slug & logo columns exist safely
ALTER TABLE public.clinics
  ADD COLUMN IF NOT EXISTS slug text,
  ADD COLUMN IF NOT EXISTS logo_url text;

ALTER TABLE public.clinic_locations
  ADD COLUMN IF NOT EXISTS branch_logo_url text;

CREATE UNIQUE INDEX IF NOT EXISTS idx_clinics_slug_lower
  ON public.clinics (LOWER(slug))
  WHERE slug IS NOT NULL AND TRIM(slug) <> '';

-- Drop previous (text, uuid) overload if present so only (text, text) exists
DROP FUNCTION IF EXISTS public.resolve_clinic_gateway(text, uuid);

-- 2. Single-clinic SECURITY DEFINER gateway resolver
CREATE OR REPLACE FUNCTION public.resolve_clinic_gateway(
  p_clinic_slug text DEFAULT NULL,
  p_clinic_id text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_slug text := NULLIF(LOWER(TRIM(COALESCE(p_clinic_slug, ''))), '');
  v_clinic_id text := NULLIF(TRIM(COALESCE(p_clinic_id, '')), '');
  v_clinic record;
  v_branches jsonb := '[]'::jsonb;
BEGIN
  IF v_clinic_id IS NOT NULL THEN
    SELECT id, name, slug, logo_url
    INTO v_clinic
    FROM public.clinics
    WHERE id::text = v_clinic_id
    LIMIT 1;
  ELSIF v_slug IS NOT NULL THEN
    SELECT id, name, slug, logo_url
    INTO v_clinic
    FROM public.clinics
    WHERE LOWER(TRIM(COALESCE(slug, ''))) = v_slug
       OR TRIM(BOTH '-' FROM LOWER(REGEXP_REPLACE(TRIM(COALESCE(name, '')), '[^a-zA-Z0-9]+', '-', 'g'))) = v_slug
    LIMIT 1;
  END IF;

  IF NOT FOUND OR v_clinic.id IS NULL THEN
    RETURN jsonb_build_object(
      'found', false,
      'clinic', NULL,
      'branches', '[]'::jsonb
    );
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', cl.id,
        'clinic_id', cl.clinic_id,
        'clinic_name', v_clinic.name,
        'branch_name', cl.branch_name,
        'branch_code', cl.branch_code,
        'branch_slug', cl.branch_slug,
        'branch_logo_url', COALESCE(cl.logo_url, cl.branch_logo_url),
        'logo_url', COALESCE(cl.logo_url, cl.branch_logo_url),
        'address', cl.address,
        'phone', cl.phone,
        'is_active', COALESCE(cl.is_active, true),
        'slot_duration_mins', cl.slot_duration_mins,
        'daily_quota', cl.daily_quota
      )
      ORDER BY cl.branch_name ASC
    ),
    '[]'::jsonb
  )
  INTO v_branches
  FROM public.clinic_locations cl
  WHERE cl.clinic_id = v_clinic.id
    AND COALESCE(cl.is_active, true) = true;

  RETURN jsonb_build_object(
    'found', true,
    'clinic', jsonb_build_object(
      'id', v_clinic.id,
      'name', v_clinic.name,
      'slug', v_clinic.slug,
      'logo_url', v_clinic.logo_url
    ),
    'branches', v_branches
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.resolve_clinic_gateway(text, text) TO anon, authenticated, service_role;

NOTIFY pgrst, 'reload schema';
