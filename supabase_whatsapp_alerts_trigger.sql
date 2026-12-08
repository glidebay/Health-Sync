-- ════════════════════════════════════════════════════════════════════════════
-- AUTOMATIC WHATSAPP ALERTS FOR CANCEL, RESCHEDULE & NEXT-IN-LINE TURN
-- Safe to run multiple times (idempotent).
-- Note: Deploy whatsapp-webhook Edge Function with --no-verify-jwt
--       (required for Meta webhooks & sb_secret_* internal pg_net calls).
-- ════════════════════════════════════════════════════════════════════════════

-- 1. Ensure pg_net extension & appointments.reschedule_reason column exist
--    (Missing reschedule_reason previously caused the trigger to fail silently!)
CREATE EXTENSION IF NOT EXISTS pg_net;

ALTER TABLE public.appointments
  ADD COLUMN IF NOT EXISTS reschedule_reason text;

-- 2. Store webhook URL & service key in app_config (safe single lookup)
INSERT INTO public.app_config (key, value, description)
VALUES
  ('edge_webhook_url', 'https://agupndzcqjofnmkhgsqc.supabase.co/functions/v1/whatsapp-webhook', 'WhatsApp Edge Function URL'),
  ('edge_service_role_key', '<YOUR_SERVICE_ROLE_KEY>', 'Service role key for pg_net internal webhook calls')
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;

-- 3. Trigger function: Fires WhatsApp alerts on Cancel, Complete (Next Turn), or Reschedule
CREATE OR REPLACE FUNCTION public.notify_appointment_whatsapp_changes()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $trig$
DECLARE
  v_url text;
  v_key text;
  v_payload jsonb;
BEGIN
  SELECT value INTO v_url FROM public.app_config WHERE key = 'edge_webhook_url' LIMIT 1;
  SELECT value INTO v_key FROM public.app_config WHERE key = 'edge_service_role_key' LIMIT 1;

  IF v_url IS NULL OR v_url LIKE '%<YOUR_PROJECT_REF>%' OR v_key IS NULL OR v_key LIKE '%<YOUR_SERVICE_ROLE_KEY>%' THEN
    RETURN NEW;
  END IF;

  IF lower(COALESCE(NEW.status, '')) = 'cancelled' AND lower(COALESCE(OLD.status, '')) <> 'cancelled' THEN
    v_payload := jsonb_build_object(
      'action', 'cancel_alert',
      'appointmentId', NEW.id,
      'reason', COALESCE(NEW.reschedule_reason, 'Cancelled by clinic desk'),
      'locationId', NEW.location_id
    );
  ELSIF lower(COALESCE(NEW.status, '')) = 'completed' AND lower(COALESCE(OLD.status, '')) <> 'completed' THEN
    v_payload := jsonb_build_object(
      'action', 'turn_alert',
      'doctorId', NEW.doctor_id,
      'locationId', NEW.location_id,
      'completedAppointmentId', NEW.id
    );
  ELSIF NEW.scheduled_time IS DISTINCT FROM OLD.scheduled_time
    AND lower(COALESCE(NEW.status, '')) IN ('waiting', 'scheduled', 'confirmed') THEN
    v_payload := jsonb_build_object(
      'action', 'reschedule_alert',
      'appointmentId', NEW.id,
      'newScheduledTime', NEW.scheduled_time,
      'reason', COALESCE(NEW.reschedule_reason, 'Rescheduled by clinic desk'),
      'locationId', NEW.location_id,
      'fromTrigger', true
    );
  ELSE
    RETURN NEW;
  END IF;

  PERFORM net.http_post(
    url := v_url,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || v_key,
      'apikey', v_key
    ),
    body := v_payload
  );

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  -- Never block appointment updates if pg_net/HTTP fails
  RETURN NEW;
END;
$trig$;

DROP TRIGGER IF EXISTS trg_notify_appointment_whatsapp_changes ON public.appointments;
CREATE TRIGGER trg_notify_appointment_whatsapp_changes
  AFTER UPDATE ON public.appointments
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_appointment_whatsapp_changes();
