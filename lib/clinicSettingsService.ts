import { supabase } from './supabaseClient';
import { logAuditEvent } from './supabaseService';
import { DbClinicLocation } from '@/types/database';

export interface UnifiedClinicSettings {
  // Clinic / Tenant Root
  clinic_id: string;
  clinic_name: string;
  clinic_phone?: string;
  clinic_email?: string;
  clinic_address?: string;
  clinic_logo_url?: string;

  // Branch Location Scoped
  location_id: string;
  branch_name: string;
  branch_code?: string;
  branch_phone?: string;
  branch_address?: string;
  branch_landmark?: string;
  branch_logo_url?: string;
  daily_quota: number;
  slot_duration_mins: number;
  gateway_pin?: string;
  pad_template_url?: string;
  rx_calibrations?: any;
  print_bg_graphic?: boolean;
  is_custom_pad_active?: boolean;
  rx_footer_text?: string;

  // Operational Configs
  allow_quota_override?: boolean;
  auto_move_unattended?: boolean;
  advance_booking_days?: number;
  require_doctor_pin_for_rx?: boolean;
  pin_autolock_minutes?: number;
  whatsapp_enabled?: boolean;
  pharmacy_realtime_stock?: boolean;
  pharmacy_generic_alerts?: boolean;
  pharmacy_expiry_threshold_days?: number;
}

export interface SaveUnifiedSettingsInput {
  clinic_id: string;
  location_id: string;
  admin_pin?: string;
  clinic_name?: string;
  clinic_phone?: string;
  clinic_email?: string;
  clinic_address?: string;
  clinic_logo_url?: string;
  branch_name?: string;
  branch_code?: string;
  branch_phone?: string;
  branch_address?: string;
  branch_landmark?: string;
  branch_logo_url?: string;
  daily_quota?: number;
  slot_duration_mins?: number;
  gateway_pin?: string;
  allow_quota_override?: boolean;
  auto_move_unattended?: boolean;
  require_doctor_pin_for_rx?: boolean;
  pin_autolock_minutes?: number;
  whatsapp_enabled?: boolean;
  pharmacy_realtime_stock?: boolean;
  pharmacy_generic_alerts?: boolean;
  pharmacy_expiry_threshold_days?: number;
  pad_template_url?: string;
  rx_calibrations?: any;
  print_bg_graphic?: boolean;
  is_custom_pad_active?: boolean;
  rx_footer_text?: string;
}

/**
 * Fetch unified clinic settings scoped strictly by clinic_id and location_id
 */
export async function fetchUnifiedClinicSettings(
  clinicId: string,
  locationId?: string,
  adminPin?: string
): Promise<{ success: boolean; settings?: UnifiedClinicSettings; error?: string }> {
  try {
    // 1. Try unified PostgreSQL RPC
    const { data: rpcData, error: rpcError } = await supabase.rpc('get_clinic_settings_unified', {
      p_clinic_id: clinicId,
      p_admin_pin: adminPin || null,
      p_location_id: locationId || null,
    });

    if (!rpcError && rpcData && rpcData.success !== false) {
      // Support both the nested 8-tab RPC payload ({ clinic, branch, app_config, prescription_layout })
      // and flat UnifiedClinicSettings payloads.
      let settings: UnifiedClinicSettings;
      if (rpcData.clinic || rpcData.branch) {
        const c = rpcData.clinic || {};
        const b = rpcData.branch || {};
        const cfg = rpcData.app_config || {};
        const rx = rpcData.prescription_layout || {};
        const parseBool = (val: any, fallback: boolean) => {
          if (typeof val === 'boolean') return val;
          if (typeof val === 'string') return val.toLowerCase() === 'true';
          return fallback;
        };
        const parseNum = (val: any, fallback: number) => {
          const n = Number(val);
          return Number.isFinite(n) && val !== null && val !== '' ? n : fallback;
        };

        settings = {
          clinic_id: c.id || clinicId,
          clinic_name: c.name || 'Clinic',
          clinic_phone: c.phone || '',
          clinic_email: c.email || '',
          clinic_address: c.address || '',
          clinic_logo_url: c.logo_url || cfg.clinic_logo_url || '',

          location_id: rpcData.selected_location_id || b.id || locationId || '',
          branch_name: b.branch_name || 'Main Branch',
          branch_code: b.branch_code || '',
          branch_phone: b.phone || '',
          branch_address: b.address || '',
          branch_landmark: b.landmark || '',
          branch_logo_url: b.logo_url || '',
          daily_quota: b.daily_quota ?? 40,
          slot_duration_mins: b.slot_duration_mins ?? 15,
          gateway_pin: b.gateway_pin || '',
          pad_template_url: b.pad_template_url || rx.pad_image_url || '',
          rx_calibrations: b.rx_calibrations || rx.coordinates || null,
          print_bg_graphic: b.print_bg_graphic ?? (rx.print_background !== false),
          is_custom_pad_active: b.is_custom_pad_active ?? Boolean(rx.enable_template),
          rx_footer_text: b.rx_footer_text || '',

          allow_quota_override: parseBool(cfg.allow_quota_override, true),
          auto_move_unattended: parseBool(cfg.auto_move_unattended, false),
          advance_booking_days: parseNum(cfg.max_advance_booking_days, 7),
          require_doctor_pin_for_rx: parseBool(cfg.require_doctor_pin_overlay, true),
          pin_autolock_minutes: String(cfg.pin_autolock_timeout_mins ?? '').trim().toLowerCase() === 'never' ? 0 : parseNum(cfg.pin_autolock_timeout_mins, 0),
          whatsapp_enabled: true,
          pharmacy_realtime_stock: parseBool(cfg.auto_deduct_inventory, true),
          pharmacy_generic_alerts: true,
          pharmacy_expiry_threshold_days: parseNum(cfg.pharmacy_low_stock_threshold, 10),
        };
      } else {
        settings = rpcData as UnifiedClinicSettings;
      }

      if ((settings.location_id || locationId) && !settings.branch_logo_url) {
        const { data: bLogo } = await supabase
          .from('clinic_locations')
          .select('logo_url')
          .eq('id', settings.location_id || locationId!)
          .maybeSingle();
        if (bLogo?.logo_url) {
          settings.branch_logo_url = bLogo.logo_url;
        }
      }
      return { success: true, settings };
    }

    // 2. Direct fallback to tables
    const { data: clinic } = await supabase
      .from('clinics')
      .select('*')
      .eq('id', clinicId)
      .maybeSingle();

    let branch: any = null;
    if (locationId) {
      const { data: b } = await supabase
        .from('clinic_locations')
        .select('*')
        .eq('id', locationId)
        .maybeSingle();
      branch = b;
    } else {
      const { data: bList } = await supabase
        .from('clinic_locations')
        .select('*')
        .eq('clinic_id', clinicId)
        .eq('is_active', true)
        .limit(1);
      branch = bList?.[0] || null;
    }

    // Fetch config parameters from app_config table (prefer branch-scoped key::locationId)
    const { data: configs } = await supabase.from('app_config').select('key, value');
    const configMap: Record<string, any> = {};
    if (configs) {
      for (const row of configs) {
        configMap[row.key] = row.value;
      }
    }
    const locSuffix = branch?.id || locationId || '';
    const getCfg = (k: string) => (locSuffix && configMap[`${k}::${locSuffix}`] !== undefined ? configMap[`${k}::${locSuffix}`] : configMap[k]);
    const parseBoolCfg = (val: any, fallback: boolean) => {
      if (val === undefined || val === null || val === '') return fallback;
      if (typeof val === 'boolean') return val;
      return String(val).toLowerCase() === 'true';
    };
    const parseNumCfg = (val: any, fallback: number) => {
      const n = Number(val);
      return Number.isFinite(n) && val !== undefined && val !== null && val !== '' ? n : fallback;
    };

    const settings: UnifiedClinicSettings = {
      clinic_id: clinicId,
      clinic_name: clinic?.name || 'Clinic',
      clinic_phone: clinic?.phone || '',
      clinic_email: clinic?.email || '',
      clinic_address: clinic?.address || '',
      clinic_logo_url: clinic?.logo_url || '',

      location_id: branch?.id || locationId || '',
      branch_name: branch?.branch_name || 'Main Branch',
      branch_code: branch?.branch_code || '',
      branch_phone: branch?.phone || '',
      branch_address: branch?.address || '',
      branch_landmark: branch?.landmark || '',
      branch_logo_url: branch?.logo_url || '',
      daily_quota: branch?.daily_quota ?? 40,
      slot_duration_mins: branch?.slot_duration_mins ?? 15,
      gateway_pin: branch?.gateway_pin || '',
      pad_template_url: branch?.pad_template_url || configMap['rx_template_url'] || '',
      rx_calibrations: branch?.rx_calibrations || configMap['rx_template_fields'] || null,
      print_bg_graphic: branch?.print_bg_graphic ?? (configMap['rx_template_print_bg'] !== false),
      is_custom_pad_active: branch?.is_custom_pad_active ?? Boolean(configMap['rx_template_enabled']),
      rx_footer_text: branch?.rx_footer_text || configMap['rx_footer_text'] || '',

      allow_quota_override: parseBoolCfg(getCfg('allow_quota_override'), true),
      auto_move_unattended: parseBoolCfg(getCfg('auto_move_unattended'), false),
      advance_booking_days: parseNumCfg(getCfg('max_advance_booking_days') ?? getCfg('advance_booking_days'), 7),
      require_doctor_pin_for_rx: parseBoolCfg(getCfg('require_doctor_pin_overlay') ?? getCfg('require_doctor_pin_for_rx'), true),
      pin_autolock_minutes: String(getCfg('pin_autolock_timeout_mins') ?? getCfg('pin_autolock_minutes') ?? '').trim().toLowerCase() === 'never'
        ? 0
        : parseNumCfg(getCfg('pin_autolock_timeout_mins') ?? getCfg('pin_autolock_minutes'), 0),
      whatsapp_enabled: parseBoolCfg(getCfg('whatsapp_booking_enabled'), true),
      pharmacy_realtime_stock: parseBoolCfg(getCfg('auto_deduct_inventory') ?? getCfg('pharmacy_realtime_stock_decrement'), true),
      pharmacy_generic_alerts: parseBoolCfg(getCfg('pharmacy_generic_molecule_alerts'), true),
      pharmacy_expiry_threshold_days: parseNumCfg(getCfg('pharmacy_low_stock_threshold') ?? getCfg('pharmacy_expiry_threshold_days'), 10),
    };

    return { success: true, settings };
  } catch (err: any) {
    console.warn('fetchUnifiedClinicSettings error:', err);
    return { success: false, error: err.message || 'Failed to fetch settings' };
  }
}

/**
 * Save unified clinic settings scoped strictly by clinic_id and location_id
 */
export async function saveUnifiedClinicSettings(
  input: SaveUnifiedSettingsInput
): Promise<{ success: boolean; message?: string; error?: string }> {
  try {
    // 1. Direct and reliable table updates
    // A. Update Clinic Root (strictly for input.clinic_id)
    if (input.clinic_id) {
      const clinicUpdates: Record<string, any> = { updated_at: new Date().toISOString() };
      let hasClinicUpdates = false;

      if (input.clinic_name !== undefined && input.clinic_name.trim()) {
        clinicUpdates.name = input.clinic_name.trim();
        hasClinicUpdates = true;
      }
      if (input.clinic_phone !== undefined) {
        clinicUpdates.phone = input.clinic_phone ? input.clinic_phone.trim() : null;
        hasClinicUpdates = true;
      }
      if (input.clinic_email !== undefined) {
        clinicUpdates.email = input.clinic_email ? input.clinic_email.trim() : null;
        hasClinicUpdates = true;
      }
      if (input.clinic_address !== undefined) {
        clinicUpdates.address = input.clinic_address ? input.clinic_address.trim() : null;
        hasClinicUpdates = true;
      }
      if (input.clinic_logo_url !== undefined) {
        clinicUpdates.logo_url = input.clinic_logo_url ? input.clinic_logo_url.trim() : null;
        hasClinicUpdates = true;
      }

      if (hasClinicUpdates) {
        await supabase.from('clinics').update(clinicUpdates).eq('id', input.clinic_id);
      }
    }

    // B. Update Branch Location
    if (input.location_id) {
      const branchUpdates: Record<string, any> = { updated_at: new Date().toISOString() };
      if (input.branch_name !== undefined && input.branch_name.trim()) branchUpdates.branch_name = input.branch_name.trim();
      if (input.branch_code !== undefined && input.branch_code.trim()) branchUpdates.branch_code = input.branch_code.trim();
      if (input.branch_phone !== undefined) branchUpdates.phone = input.branch_phone ? input.branch_phone.trim() : null;
      if (input.branch_address !== undefined) branchUpdates.address = input.branch_address ? input.branch_address.trim() : null;
      if (input.branch_landmark !== undefined) branchUpdates.landmark = input.branch_landmark ? input.branch_landmark.trim() : null;
      if (input.branch_logo_url !== undefined) branchUpdates.logo_url = input.branch_logo_url ? input.branch_logo_url.trim() : null;
      if (input.daily_quota !== undefined) branchUpdates.daily_quota = Math.max(1, Math.min(500, input.daily_quota));
      if (input.slot_duration_mins !== undefined) branchUpdates.slot_duration_mins = Math.max(5, Math.min(180, input.slot_duration_mins));
      if (input.gateway_pin !== undefined) branchUpdates.gateway_pin = input.gateway_pin ? input.gateway_pin.trim() : null;
      if (input.pad_template_url !== undefined) branchUpdates.pad_template_url = input.pad_template_url;
      if (input.rx_calibrations !== undefined) branchUpdates.rx_calibrations = input.rx_calibrations;
      if (input.print_bg_graphic !== undefined) branchUpdates.print_bg_graphic = input.print_bg_graphic;
      if (input.is_custom_pad_active !== undefined) branchUpdates.is_custom_pad_active = input.is_custom_pad_active;
      if (input.rx_footer_text !== undefined) branchUpdates.rx_footer_text = input.rx_footer_text;

      await supabase.from('clinic_locations').update(branchUpdates).eq('id', input.location_id);
    }

    // C. Update app_config for operational flags (strictly branch-scoped when location_id is present)
    const configEntries: { key: string; value: any }[] = [];
    const pushCfg = (key: string, value: any) => {
      if (input.location_id) {
        configEntries.push({ key: `${key}::${input.location_id}`, value: String(value) });
      } else {
        configEntries.push({ key, value: String(value) });
      }
    };
    if (input.allow_quota_override !== undefined) pushCfg('allow_quota_override', input.allow_quota_override);
    if (input.auto_move_unattended !== undefined) pushCfg('auto_move_unattended', input.auto_move_unattended);
    if (input.require_doctor_pin_for_rx !== undefined) {
      pushCfg('require_doctor_pin', input.require_doctor_pin_for_rx);
      pushCfg('require_doctor_pin_for_rx', input.require_doctor_pin_for_rx);
      pushCfg('require_doctor_pin_overlay', input.require_doctor_pin_for_rx);
    }
    if (input.pin_autolock_minutes !== undefined) {
      pushCfg('pin_autolock_minutes', input.pin_autolock_minutes);
      pushCfg('pin_autolock_timeout_mins', input.pin_autolock_minutes);
    }
    if (input.whatsapp_enabled !== undefined) pushCfg('whatsapp_booking_enabled', input.whatsapp_enabled);
    if (input.pharmacy_realtime_stock !== undefined) {
      pushCfg('pharmacy_realtime_stock_decrement', input.pharmacy_realtime_stock);
      pushCfg('auto_deduct_inventory', input.pharmacy_realtime_stock);
    }
    if (input.pharmacy_generic_alerts !== undefined) pushCfg('pharmacy_generic_molecule_alerts', input.pharmacy_generic_alerts);
    if (input.pharmacy_expiry_threshold_days !== undefined) {
      pushCfg('pharmacy_expiry_threshold_days', input.pharmacy_expiry_threshold_days);
      pushCfg('pharmacy_low_stock_threshold', input.pharmacy_expiry_threshold_days);
    }

    for (const entry of configEntries) {
      await supabase.from('app_config').upsert(entry, { onConflict: 'key' });
    }

    // Optional: Call 8-tab PostgreSQL RPC for server-side validation & branch-wise persistence
    if (input.admin_pin) {
      try {
        await supabase.rpc('save_clinic_settings_unified', {
          p_clinic_id: input.clinic_id,
          p_admin_pin: input.admin_pin,
          p_location_id: input.location_id,
          p_clinic_name: input.clinic_name || null,
          p_clinic_phone: input.clinic_phone || null,
          p_clinic_address: input.clinic_address || null,
          p_clinic_logo_url: input.clinic_logo_url || null,
          p_prescription_footer: input.rx_footer_text || null,
          p_branch_name: input.branch_name || null,
          p_branch_phone: input.branch_phone || null,
          p_branch_address: input.branch_address || null,
          p_branch_landmark: input.branch_landmark || null,
          p_branch_map_link: null,
          p_daily_quota: input.daily_quota ?? null,
          p_slot_duration_mins: input.slot_duration_mins ?? null,
          p_allow_quota_override:
            input.allow_quota_override !== undefined ? String(input.allow_quota_override) : null,
          p_auto_move_unattended:
            input.auto_move_unattended !== undefined ? String(input.auto_move_unattended) : null,
          p_welcome_message: null,
          p_whatsapp_phone_number_id: null,
          p_whatsapp_waba_id: null,
          p_max_advance_days: null,
          p_booking_ttl_hours: null,
          p_auto_deduct_inventory:
            input.pharmacy_realtime_stock !== undefined ? String(input.pharmacy_realtime_stock) : null,
          p_low_stock_threshold:
            input.pharmacy_expiry_threshold_days !== undefined
              ? String(input.pharmacy_expiry_threshold_days)
              : null,
          p_gateway_pin: input.gateway_pin || null,
          p_require_doctor_pin:
            input.require_doctor_pin_for_rx !== undefined ? String(input.require_doctor_pin_for_rx) : null,
          p_pin_autolock_mins:
            input.pin_autolock_minutes !== undefined ? String(input.pin_autolock_minutes) : null,
        });
      } catch {}
    }

    // D. Audit log entry (respects audit_log_level)
    await logAuditEvent({
      action: 'UPDATE_UNIFIED_SETTINGS',
      entity: 'CLINIC_SETTINGS',
      entityId: input.location_id || input.clinic_id,
      category: 'admin',
      details: {
        clinic_id: input.clinic_id,
        location_id: input.location_id,
      },
    });

    return { success: true, message: 'Settings saved successfully' };
  } catch (err: any) {
    console.error('saveUnifiedClinicSettings error:', err);
    return { success: false, error: err.message || 'Failed to save settings' };
  }
}

/**
 * Save custom prescription layout for a branch
 */
export async function savePrescriptionLayout(params: {
  clinicId: string;
  locationId: string;
  adminPin?: string;
  enableTemplate: boolean;
  printBackground: boolean;
  padImageUrl: string;
  fieldCoordinatesJson: string | object;
}): Promise<{ success: boolean; message?: string }> {
  try {
    const { data, error } = await supabase.rpc('save_prescription_layout', {
      p_clinic_id: params.clinicId,
      p_admin_pin: params.adminPin || null,
      p_location_id: params.locationId,
      p_enable_template: params.enableTemplate,
      p_print_background: params.printBackground,
      p_pad_image_url: params.padImageUrl,
      p_field_coordinates_json: typeof params.fieldCoordinatesJson === 'string'
        ? params.fieldCoordinatesJson
        : JSON.stringify(params.fieldCoordinatesJson),
    });

    if (!error && data && data.success !== false) {
      return { success: true, message: data.message || 'Prescription layout saved.' };
    }

    // Direct fallback
    await supabase
      .from('clinic_locations')
      .update({
        is_custom_pad_active: params.enableTemplate,
        print_bg_graphic: params.printBackground,
        pad_template_url: params.padImageUrl,
        rx_calibrations: typeof params.fieldCoordinatesJson === 'string'
          ? JSON.parse(params.fieldCoordinatesJson)
          : params.fieldCoordinatesJson,
        updated_at: new Date().toISOString(),
      })
      .eq('id', params.locationId);

    return { success: true, message: 'Prescription layout saved successfully.' };
  } catch (err: any) {
    return { success: false, message: err.message || 'Failed to save layout.' };
  }
}

/**
 * Reset branch settings to defaults
 */
export async function resetBranchSettingsToDefaults(
  clinicId: string,
  locationId: string,
  adminPin?: string
): Promise<{ success: boolean; message?: string }> {
  try {
    const { data, error } = await supabase.rpc('reset_branch_settings_to_defaults', {
      p_clinic_id: clinicId,
      p_admin_pin: adminPin || null,
      p_location_id: locationId,
    });

    if (!error && data && data.success !== false) {
      return { success: true, message: data.message };
    }

    // Direct fallback
    await supabase
      .from('clinic_locations')
      .update({
        daily_quota: 40,
        slot_duration_mins: 15,
        is_custom_pad_active: false,
        print_bg_graphic: true,
        updated_at: new Date().toISOString(),
      })
      .eq('id', locationId);

    return { success: true, message: 'Branch settings reset to defaults.' };
  } catch (err: any) {
    return { success: false, message: err.message || 'Failed to reset settings.' };
  }
}
