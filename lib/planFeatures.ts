import { supabase } from '@/lib/supabaseClient';
import { NavSection } from '@/types';

export type PlanTier = 'basic' | 'advanced' | 'pro';

export const PLAN_TIER_STORAGE_KEY = 'healthsync_plan_tier';
export const SESSION_TOKEN_STORAGE_KEY = 'healthsync_pin_session_token';

export interface PlanDefinition {
  tier: PlanTier;
  label: string;
  tagline: string;
  maxBranches: number; // Infinity for unlimited
  maxDoctors: number; // Infinity for unlimited
  maxDevicesPerPin: number; // Infinity for unlimited
  historyDays: number; // Infinity for unlimited
  features: {
    consultation: boolean;
    whatsappBooking: boolean;
    pharmacy: boolean;
    analyticsFull: boolean;
    customRx: boolean;
    whatsappAutomation: boolean;
    multiBranch: boolean;
    sessionManager: boolean;
  };
}

export const PLAN_CONFIG: Record<PlanTier, PlanDefinition> = {
  basic: {
    tier: 'basic',
    label: 'Basic',
    tagline: 'Consulting & Queue Essentials',
    maxBranches: 1,
    maxDoctors: 2,
    maxDevicesPerPin: 1,
    historyDays: 30,
    features: {
      consultation: true,
      whatsappBooking: true,
      pharmacy: false,
      analyticsFull: false,
      customRx: false,
      whatsappAutomation: true,
      multiBranch: false,
      sessionManager: false,
    },
  },
  advanced: {
    tier: 'advanced',
    label: 'Advanced',
    tagline: 'Clinic + Pharmacy ERP',
    maxBranches: 2,
    maxDoctors: 5,
    maxDevicesPerPin: 3,
    historyDays: 365,
    features: {
      consultation: true,
      whatsappBooking: true,
      pharmacy: true,
      analyticsFull: false,
      customRx: false,
      whatsappAutomation: true,
      multiBranch: true,
      sessionManager: false,
    },
  },
  pro: {
    tier: 'pro',
    label: 'Pro',
    tagline: 'Full Automation & Multi-Branch',
    maxBranches: Number.POSITIVE_INFINITY,
    maxDoctors: Number.POSITIVE_INFINITY,
    maxDevicesPerPin: Number.POSITIVE_INFINITY,
    historyDays: Number.POSITIVE_INFINITY,
    features: {
      consultation: true,
      whatsappBooking: true,
      pharmacy: true,
      analyticsFull: true,
      customRx: true,
      whatsappAutomation: true,
      multiBranch: true,
      sessionManager: true,
    },
  },
};

export function normalizePlanTier(raw?: string | null): PlanTier {
  const v = String(raw || '').trim().toLowerCase();
  if (v === 'basic') return 'basic';
  if (v === 'advanced' || v === 'standard') return 'advanced';
  return 'pro';
}

export function getStoredPlanTier(): PlanTier {
  if (typeof window === 'undefined') return 'pro';
  return normalizePlanTier(localStorage.getItem(PLAN_TIER_STORAGE_KEY));
}

export function savePlanTierLocal(tier: PlanTier) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(PLAN_TIER_STORAGE_KEY, tier);
}

export function getStoredSessionToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(SESSION_TOKEN_STORAGE_KEY);
}

export function saveSessionTokenLocal(token: string) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(SESSION_TOKEN_STORAGE_KEY, token);
}

export function clearSessionTokenLocal() {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(SESSION_TOKEN_STORAGE_KEY);
}

export function getRequiredTierForSection(section: NavSection): PlanTier {
  if (section === 'inventory') return 'advanced';
  if (section === 'analytics') return 'pro';
  return 'basic';
}

export function canAccessNavSection(tier: PlanTier, section: NavSection): boolean {
  const cfg = PLAN_CONFIG[tier];
  if (section === 'inventory') return cfg.features.pharmacy;
  if (section === 'analytics') return cfg.features.analyticsFull;
  return true;
}

export function getRequiredTierForSettingsCategory(categoryId: string): PlanTier {
  if (categoryId === 'Pharmacy & Inventory Safeguards') return 'advanced';
  if (categoryId === 'Multi-Branch & Locations') return 'advanced';
  if (categoryId === 'Custom Prescription') {
    return 'pro';
  }
  return 'basic';
}

export function canAccessSettingsCategory(tier: PlanTier, categoryId: string): boolean {
  const cfg = PLAN_CONFIG[tier];
  if (categoryId === 'Pharmacy & Inventory Safeguards') return cfg.features.pharmacy;
  if (categoryId === 'Multi-Branch & Locations') return cfg.features.multiBranch;
  if (categoryId === 'Custom Prescription') return cfg.features.customRx;
  if (categoryId === 'WhatsApp & Communication Automation') return cfg.features.whatsappAutomation;
  return true;
}

export function getDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'Web Browser';
  const ua = navigator.userAgent || '';
  const isElectron = ua.toLowerCase().includes('electron');
  const os = ua.includes('Windows')
    ? 'Windows'
    : ua.includes('Mac')
    ? 'macOS'
    : ua.includes('Android')
    ? 'Android'
    : ua.includes('iPhone') || ua.includes('iPad')
    ? 'iOS'
    : 'Desktop';
  const browser = isElectron
    ? 'Desktop App'
    : ua.includes('Edg/')
    ? 'Edge'
    : ua.includes('Chrome/')
    ? 'Chrome'
    : ua.includes('Firefox/')
    ? 'Firefox'
    : ua.includes('Safari/')
    ? 'Safari'
    : 'Browser';
  return `${os} · ${browser}`;
}

export interface CreatePinSessionResult {
  success: boolean;
  session_token?: string;
  plan_tier?: PlanTier;
  max_devices?: number;
  active_devices?: number;
  error_code?: string;
  error_message?: string;
}

export async function createPinSession(params: {
  clinicId: string;
  locationId?: string | null;
  pinRole: 'admin' | 'branch' | 'doctor';
  actorId: string;
  deviceLabel?: string;
  replaceOldest?: boolean;
}): Promise<CreatePinSessionResult> {
  try {
    const { data, error } = await supabase.rpc('create_pin_session', {
      p_clinic_id: params.clinicId,
      p_location_id: params.locationId || null,
      p_pin_role: params.pinRole,
      p_actor_id: params.actorId,
      p_device_label: params.deviceLabel || getDeviceLabel(),
      p_replace_oldest: Boolean(params.replaceOldest),
    });

    if (error) {
      // Fail-open if SQL migration hasn't been executed yet so login isn't bricked
      if (error.code === '42883' || error.code === 'PGRST202') {
        return { success: true };
      }
      console.warn('create_pin_session error:', error.message);
      return { success: true };
    }

    if (data && data.success === false) {
      return {
        success: false,
        error_code: data.error_code,
        error_message: data.error_message,
        plan_tier: normalizePlanTier(data.plan_tier),
        max_devices: data.max_devices,
        active_devices: data.active_devices,
      };
    }

    if (data?.session_token) {
      saveSessionTokenLocal(String(data.session_token));
    }
    if (data?.plan_tier) {
      savePlanTierLocal(normalizePlanTier(data.plan_tier));
    }

    return {
      success: true,
      session_token: data?.session_token,
      plan_tier: data?.plan_tier ? normalizePlanTier(data.plan_tier) : undefined,
      max_devices: data?.max_devices,
    };
  } catch {
    return { success: true };
  }
}

export async function heartbeatPinSession(
  sessionToken: string
): Promise<{ valid: boolean; reason?: string; plan_tier?: PlanTier }> {
  try {
    const { data, error } = await supabase.rpc('heartbeat_pin_session', {
      p_session_token: sessionToken,
    });
    if (error) {
      return { valid: true };
    }
    if (data && data.valid === false) {
      return { valid: false, reason: data.reason };
    }
    if (data?.plan_tier) {
      savePlanTierLocal(normalizePlanTier(data.plan_tier));
    }
    return {
      valid: true,
      plan_tier: data?.plan_tier ? normalizePlanTier(data.plan_tier) : undefined,
    };
  } catch {
    return { valid: true };
  }
}

export async function revokePinSession(
  sessionToken?: string | null,
  sessionId?: string | null
): Promise<boolean> {
  try {
    if (!sessionToken && !sessionId) return true;
    const { error } = await supabase.rpc('revoke_pin_session', {
      p_session_token: sessionToken || null,
      p_session_id: sessionId || null,
    });
    if (sessionToken) {
      clearSessionTokenLocal();
    }
    return !error;
  } catch {
    if (sessionToken) clearSessionTokenLocal();
    return false;
  }
}

export interface ActivePinSessionItem {
  id: string;
  location_id?: string | null;
  pin_role: string;
  actor_id: string;
  device_label: string;
  last_seen_at: string;
  created_at: string;
}

export async function listActivePinSessions(clinicId: string): Promise<ActivePinSessionItem[]> {
  try {
    const { data, error } = await supabase.rpc('list_active_pin_sessions', {
      p_clinic_id: clinicId,
    });
    if (error || !data?.items) return [];
    return Array.isArray(data.items) ? data.items : [];
  } catch {
    return [];
  }
}

export async function fetchClinicPlanTier(
  clinicId?: string | null,
  locationId?: string | null
): Promise<PlanTier | null> {
  try {
    const { data, error } = await supabase.rpc('get_clinic_plan_tier', {
      p_clinic_id: clinicId || null,
      p_location_id: locationId || null,
    });
    if (error || !data) return null;
    const tier = normalizePlanTier(String(data));
    savePlanTierLocal(tier);
    return tier;
  } catch {
    return null;
  }
}
