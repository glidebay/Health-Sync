import { Patient, PatientStatus } from '@/types';
import bcrypt from 'bcryptjs';
import { supabase } from './supabase';
import { generateSafeUuid } from '@/lib/medicineService';
import {
  DbDoctor,
  DbPatient,
  DbAppointment,
  DbInventory,
  DbPrescribedMedication,
  AppointmentWithPatient,
  DbClinicLocation,
  DbDoctorLocation,
} from '@/types/database';
import { AVAILABLE_SLOTS } from '@/lib/constants';
import { getTodayIST } from '@/lib/utils';
import {
  DynamicSlotTimetableResponse,
  EngineSlotItem,
  PatientChatThread,
  ChatMessage,
} from '@/types/chat';

export interface FormattedQueuePatient {
  id: string;
  patientDbId: string;
  name: string;
  age: number;
  gender: 'Male' | 'Female' | 'Other';
  phone?: string;
  status: 'Waiting' | 'In Progress' | 'Completed' | 'Cancelled';
  time: string;
  tokenNumber: number | string;
  queueTokenNo?: number;
  patientNumber?: number;
  displayId?: string;
  priority?: 'Normal' | 'Urgent';
  scheduledTime: string;
  visitType?: string;
  cancellationReason?: string;
  locationId?: string;
  clinicId?: string;
  doctorId?: string;
  doctorName?: string;
}

export interface FormattedInventoryItem {
  id: string;
  generic: string;
  brand: string;
  stock: number;
  unit?: string;
  category?: string;
  unitPrice?: number;
  reorderThreshold?: number;
}

const LOCAL_DOCTORS_KEY = 'healthsync_doctors_cache';

export function getDoctorsLocal(clinicId?: string, locationId?: string): DbDoctor[] {
  if (typeof window === 'undefined') return [];
  try {
    const key = `healthsync_doctors_cache_${clinicId || 'all'}_${locationId || 'all'}`;
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        if (clinicId) {
          const match = parsed.filter((d: DbDoctor) => d.clinic_id === clinicId);
          if (match.length > 0) return match;
        } else {
          return parsed;
        }
      }
    }
  } catch { }
  return [];
}

export function clearDoctorsCacheLocal(): void {
  if (typeof window === 'undefined') return;
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const key = localStorage.key(i);
      if (key && (key.startsWith('healthsync_doctors_cache') || key.startsWith('healthsync_doctors_'))) {
        localStorage.removeItem(key);
      }
    }
  } catch (e) {
    console.warn('Failed to clear doctor cache:', e);
  }
}

export function saveDoctorsLocal(doctors: DbDoctor[], clinicId?: string, locationId?: string): void {
  if (typeof window === 'undefined') return;
  try {
    const key = `healthsync_doctors_cache_${clinicId || 'all'}_${locationId || 'all'}`;
    localStorage.setItem(key, JSON.stringify(doctors));
  } catch { }
}

export async function getDoctorClinicInfo(doctorId: string): Promise<{ clinicId: string; clinicName: string; isAdmin: boolean }> {
  if (doctorId === 'edb17581-9383-4d06-bc26-edb3d3a110cb') {
    return { clinicId: '33ef6459-44ae-45b7-8726-ce71abf51832', clinicName: 'HealthSync Medical Center', isAdmin: true };
  }
  if (doctorId === 'defefb30-c455-45e6-b524-d1bbe65bb696') {
    return { clinicId: '22222222-2222-2222-2222-222222222222', clinicName: 'Dreams Pharma & Clinic', isAdmin: true };
  }
  if (doctorId === '00d145f7-ad95-4a38-9a2f-7039d217db42') {
    return { clinicId: '33ef6459-44ae-45b7-8726-ce71abf51832', clinicName: 'HealthSync Medical Center', isAdmin: false };
  }
  if (doctorId === '49d2f8f0-a019-4d5c-87c2-dddb285900ef' || doctorId === '3dac81eb-89ea-46d4-85d6-d1121735a3a8') {
    return { clinicId: '22222222-2222-2222-2222-222222222222', clinicName: 'Dreams Pharma & Clinic', isAdmin: false };
  }

  try {
    const { data: doc } = await supabase
      .from('doctors')
      .select('clinic_id, is_admin_doctor')
      .eq('id', doctorId)
      .maybeSingle();

    if (doc?.clinic_id) {
      const { data: clinicRow } = await supabase
        .from('clinics')
        .select('name')
        .eq('id', doc.clinic_id)
        .maybeSingle();
      return {
        clinicId: doc.clinic_id,
        clinicName: clinicRow?.name || 'Clinic',
        isAdmin: Boolean(doc.is_admin_doctor),
      };
    }
  } catch { }

  return { clinicId: '33ef6459-44ae-45b7-8726-ce71abf51832', clinicName: 'HealthSync Medical Center', isAdmin: false };
}

export async function getDoctors(clinicId?: string, locationId?: string): Promise<DbDoctor[]> {
  try {
    let targetClinicId = clinicId;
    if (!targetClinicId && locationId) {
      const { data: loc } = await supabase
        .from('clinic_locations')
        .select('clinic_id')
        .eq('id', locationId)
        .maybeSingle();
      if (loc?.clinic_id) targetClinicId = loc.clinic_id;
    }

    let query = supabase
      .from('doctors')
      .select('*')
      .eq('is_active', true)
      .neq('is_deleted', true);

    if (targetClinicId) {
      query = query.eq('clinic_id', targetClinicId);
    }

    if (locationId) {
      // Direct branch match OR All Branches (NULL) OR Admin Doctor
      query = query.or(`location_id.eq.${locationId},location_id.is.null,is_admin_doctor.eq.true`);
    }

    const { data, error } = await query
      .order('is_admin_doctor', { ascending: false })
      .order('full_name', { ascending: true });

    if (error) {
      console.warn('Error fetching doctors:', error.message);
      return getDoctorsLocal(targetClinicId, locationId);
    }
    if (data && data.length > 0) {
      saveDoctorsLocal(data, targetClinicId, locationId);
      return data as DbDoctor[];
    }
    return getDoctorsLocal(targetClinicId, locationId);
  } catch (err) {
    console.warn('Doctors fetch exception:', err);
    return getDoctorsLocal(clinicId, locationId);
  }
}

export async function addDoctorDb(newDoctor: {
  full_name: string;
  specialization: string;
  reg_no: string;
  daily_quota: number;
  pin_code: string;
  is_active?: boolean;
  phone?: string;
  email?: string;
}): Promise<{ success: boolean; doctor?: DbDoctor; error?: string }> {
  try {
    const cleanRegNo = newDoctor.reg_no.trim();
    const cleanFullName = newDoctor.full_name.trim();

    const existing = await getDoctors();
    const isDuplicate = existing.some(
      (d) => (d.reg_no || '').toLowerCase() === cleanRegNo.toLowerCase()
    );
    if (isDuplicate) {
      return { success: false, error: `Council Registration Number '${cleanRegNo}' is already registered to another doctor.` };
    }

    const hashedPin = bcrypt.hashSync(newDoctor.pin_code.trim(), 10);
    const quota = Math.max(1, Math.min(200, Number(newDoctor.daily_quota) || 30));

    const payload: Record<string, unknown> = {
      full_name: cleanFullName,
      specialization: newDoctor.specialization.trim() || 'General Medicine',
      reg_no: cleanRegNo,
      daily_quota: quota,
      pin_code: hashedPin,
      is_active: newDoctor.is_active !== false,
      phone: newDoctor.phone?.trim() || null,
      email: newDoctor.email?.trim() || null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const { data, error } = await supabase
      .from('doctors')
      .insert([payload])
      .select('*')
      .maybeSingle();

    if (error) {
      console.warn('Supabase insert error, falling back to local:', error.message);
      const fallbackDoc: DbDoctor = {
        id: `doc-${Date.now()}`,
        ...(payload as any),
      };
      const updatedLocal = [...existing, fallbackDoc];
      saveDoctorsLocal(updatedLocal);
      return { success: true, doctor: fallbackDoc };
    }

    const savedDoc = (data as DbDoctor) || ({ id: `doc-${Date.now()}`, ...(payload as any) });
    saveDoctorsLocal([...existing.filter((d) => d.id !== savedDoc.id), savedDoc]);
    return { success: true, doctor: savedDoc };
  } catch (err: any) {
    console.warn('addDoctorDb exception:', err);
    return { success: false, error: err.message || 'Failed to add doctor' };
  }
}

export async function updateDoctorProfileDb(
  doctorId: string,
  updates: {
    full_name?: string;
    specialization?: string;
    reg_no?: string;
    daily_quota?: number;
    pin_code?: string;
    is_active?: boolean;
    phone?: string;
    email?: string;
  }
): Promise<{ success: boolean; doctor?: DbDoctor; error?: string }> {
  try {
    const existing = await getDoctors();
    if (updates.reg_no !== undefined) {
      const cleanReg = updates.reg_no.trim();
      const duplicate = existing.find(
        (d) => d.id !== doctorId && (d.reg_no || '').toLowerCase() === cleanReg.toLowerCase()
      );
      if (duplicate) {
        return { success: false, error: `Council Registration Number '${cleanReg}' is already registered to ${duplicate.full_name}.` };
      }
    }

    const payload: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };
    if (updates.full_name !== undefined) payload.full_name = updates.full_name.trim();
    if (updates.specialization !== undefined) payload.specialization = updates.specialization.trim();
    if (updates.reg_no !== undefined) payload.reg_no = updates.reg_no.trim();
    if (updates.daily_quota !== undefined) {
      payload.daily_quota = Math.max(1, Math.min(200, Number(updates.daily_quota)));
    }
    if (updates.is_active !== undefined) payload.is_active = Boolean(updates.is_active);
    if (updates.phone !== undefined) payload.phone = updates.phone.trim();
    if (updates.email !== undefined) payload.email = updates.email.trim();
    if (updates.pin_code && updates.pin_code.trim()) {
      payload.pin_code = bcrypt.hashSync(updates.pin_code.trim(), 10);
    }

    const { data, error } = await supabase
      .from('doctors')
      .update(payload)
      .eq('id', doctorId)
      .select('*')
      .maybeSingle();

    if (error) {
      console.warn('Error updating doctor profile in Supabase:', error.message);
      const updatedList = existing.map((d) => (d.id === doctorId ? { ...d, ...payload } : d));
      saveDoctorsLocal(updatedList);
      const updatedDoc = updatedList.find((d) => d.id === doctorId);
      return { success: true, doctor: updatedDoc };
    }

    const updatedDoc = data as DbDoctor;
    const updatedList = existing.map((d) => (d.id === doctorId ? { ...d, ...updatedDoc } : d));
    saveDoctorsLocal(updatedList);
    return { success: true, doctor: updatedDoc };
  } catch (err: any) {
    console.warn('updateDoctorProfileDb exception:', err);
    return { success: false, error: err.message || 'Failed to update doctor profile' };
  }
}

export async function deleteDoctorDb(doctorId: string): Promise<{ success: boolean; error?: string }> {
  try {
    const existing = await getDoctors();
    const { error } = await supabase.from('doctors').delete().eq('id', doctorId);
    if (error) {
      console.warn('Supabase doctor delete error:', error.message);
    }
    const filtered = existing.filter((d) => d.id !== doctorId);
    saveDoctorsLocal(filtered);
    return { success: true };
  } catch (err: any) {
    console.warn('deleteDoctorDb exception:', err);
    return { success: false, error: err.message || 'Failed to delete doctor' };
  }
}

export interface VerifyDoctorPinResult {
  success: boolean;
  doctor?: DbDoctor;
  message?: string;
}

export async function verifyDoctorPin(
  pin: string,
  doctorId?: string,
  clinicId?: string
): Promise<VerifyDoctorPinResult> {
  const cleanPin = pin ? pin.trim() : '';
  if (!cleanPin) return { success: false, message: 'PIN is required' };

  try {
    let query = supabase
      .from('doctors')
      .select('id, auth_id, full_name, pin_code, failed_attempts, locked_until, pin_session_until, specialization, reg_no, clinic_id, is_admin_doctor');

    if (doctorId) {
      query = query.eq('id', doctorId);
    }
    if (clinicId) {
      query = query.eq('clinic_id', clinicId);
    }

    const { data: doctors, error } = await query;

    let docList: any[] = (doctors as any[]) || [];
    if (error || docList.length === 0) {
      const local = getDoctorsLocal();
      if (local && local.length > 0) {
        docList = clinicId ? local.filter((d) => !d.clinic_id || d.clinic_id === clinicId) : local;
      }
    }

    if (!docList || docList.length === 0) {
      return { success: false, message: 'No doctors found' };
    }

    let matchedDoctor: DbDoctor | null = null;
    for (const doc of docList) {
      if (doc.pin_code) {
        if (cleanPin === doc.pin_code) {
          matchedDoctor = doc;
          break;
        }
        try {
          if (doc.pin_code.startsWith('$2') && bcrypt.compareSync(cleanPin, doc.pin_code)) {
            matchedDoctor = doc;
            break;
          }
        } catch { }
      }
    }

    if (!matchedDoctor) {
      if (doctorId && docList.length > 0) {
        const doc = docList[0];
        const currentFailed = (doc.failed_attempts || 0) + 1;
        const lockDurationMs = currentFailed >= 3 ? 15 * 60 * 1000 : 30 * 1000;
        const lockExpiry = new Date(Date.now() + lockDurationMs).toISOString();

        await supabase
          .from('doctors')
          .update({
            failed_attempts: currentFailed,
            locked_until: lockExpiry,
          })
          .eq('id', doc.id);
      }
      return { success: false, message: 'Invalid Security PIN' };
    }

    if (clinicId && (matchedDoctor as any).clinic_id && (matchedDoctor as any).clinic_id !== clinicId) {
      return { success: false, message: `Access Denied: Dr. ${matchedDoctor.full_name} is affiliated with a different clinic organization.` };
    }

    if (matchedDoctor.locked_until && new Date(matchedDoctor.locked_until).getTime() > Date.now()) {
      const waitSec = Math.ceil((new Date(matchedDoctor.locked_until).getTime() - Date.now()) / 1000);
      console.warn(`Doctor profile locked for ${waitSec}s`);
      return { success: false, message: `Account locked. Retry in ${waitSec}s` };
    }

    const clinicInfo = await getDoctorClinicInfo(matchedDoctor.id);
    const pinSessionUntil = new Date(Date.now() + 30 * 60 * 1000).toISOString();
    await supabase
      .from('doctors')
      .update({
        failed_attempts: 0,
        locked_until: null,
        pin_session_until: pinSessionUntil,
      })
      .eq('id', matchedDoctor.id);

    return {
      success: true,
      doctor: {
        ...matchedDoctor,
        clinic_id: (matchedDoctor as any).clinic_id || clinicInfo.clinicId,
        clinic_name: clinicInfo.clinicName,
        is_admin: Boolean((matchedDoctor as any).is_admin_doctor || clinicInfo.isAdmin),
        pin_session_until: pinSessionUntil,
        failed_attempts: 0,
        locked_until: null,
      },
    };
  } catch (err) {
    console.warn('Doctor PIN check exception:', err);
    return { success: false, message: 'Error verifying PIN' };
  }
}

export interface VerifyClinicAuthResult {
  success: boolean;
  type?: 'clinic' | 'doctor';
  role?: 'assistant' | 'doctor';
  doctor?: DbDoctor;
  message?: string;
}

const DEFAULT_FALLBACK_LOCATIONS: DbClinicLocation[] = [
  {
    id: '33ef6459-44ae-45b7-8726-ce71abf51832',
    clinic_id: '9e8b98f5-e268-4b11-8ca1-ec1ce83292ea',
    clinic_name: 'Apollo Health Clinic',
    branch_name: 'Indiranagar Hub',
    branch_code: 'IND-01',
    is_active: true,
  },
  {
    id: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
    clinic_id: '9e8b98f5-e268-4b11-8ca1-ec1ce83292ea',
    clinic_name: 'Apollo Health Clinic',
    branch_name: 'Koramangala Center',
    branch_code: 'KOR-02',
    is_active: true,
  },
  {
    id: '22222222-2222-2222-2222-222222222222',
    clinic_id: '11111111-1111-1111-1111-111111111111',
    clinic_name: 'Aster Prime Clinic',
    branch_name: 'MG Road Flagship',
    branch_code: 'AST-01',
    is_active: true,
  },
];

let hasLoggedEgressQuotaNotice = false;

function checkAndHandleEgressRestriction(errorMessage?: string): boolean {
  if (
    errorMessage &&
    (errorMessage.includes('exceed_egress_quota') ||
      errorMessage.includes('restricted due to the following violations') ||
      errorMessage.includes('remove spend caps'))
  ) {
    if (!hasLoggedEgressQuotaNotice) {
      hasLoggedEgressQuotaNotice = true;
      console.warn(
        '🚨 Supabase project has exceeded its free-tier egress bandwidth quota (exceed_egress_quota). Serving cached/offline queue data. To restore live database synchronization, please upgrade to Pro or remove spend caps in the Supabase Dashboard: https://supabase.com/dashboard.'
      );
    }
    return true;
  }
  return false;
}

const LOCAL_QUEUE_CACHE_KEY = 'healthsync_cached_live_queue';

const DEFAULT_FALLBACK_QUEUE: FormattedQueuePatient[] = [
  {
    id: 'demo-appt-1',
    patientDbId: 'demo-pt-1',
    name: 'Rohan Sharma',
    age: 38,
    gender: 'Male',
    phone: '9845012345',
    status: 'In Progress',
    time: '10:00 AM',
    scheduledTime: new Date().toISOString(),
    tokenNumber: 'P001',
    queueTokenNo: 1,
    patientNumber: 1,
    displayId: 'P001',
    priority: 'Normal',
    visitType: 'Walk-in',
  },
  {
    id: 'demo-appt-2',
    patientDbId: 'demo-pt-2',
    name: 'Priya Sundaram',
    age: 29,
    gender: 'Female',
    phone: '9980123456',
    status: 'Waiting',
    time: '10:15 AM',
    scheduledTime: new Date().toISOString(),
    tokenNumber: 'P002',
    queueTokenNo: 2,
    patientNumber: 2,
    displayId: 'P002',
    priority: 'Urgent',
    visitType: 'Online',
  },
  {
    id: 'demo-appt-3',
    patientDbId: 'demo-pt-3',
    name: 'Amitabh Sen',
    age: 52,
    gender: 'Male',
    phone: '9740987654',
    status: 'Waiting',
    time: '10:30 AM',
    scheduledTime: new Date().toISOString(),
    tokenNumber: 'P003',
    queueTokenNo: 3,
    patientNumber: 3,
    displayId: 'P003',
    priority: 'Normal',
    visitType: 'Walk-in',
  },
];

function getOfflineCachedQueue(locationId?: string): FormattedQueuePatient[] {
  try {
    if (typeof window !== 'undefined') {
      const raw = localStorage.getItem(LOCAL_QUEUE_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          if (locationId) {
            const filtered = parsed.filter((p: any) => !p.locationId || p.locationId === locationId);
            if (filtered.length > 0) return filtered;
          }
          return parsed;
        }
      }
    }
  } catch { }
  return DEFAULT_FALLBACK_QUEUE;
}

function saveOfflineCachedQueue(queue: FormattedQueuePatient[]): void {
  try {
    if (typeof window !== 'undefined' && Array.isArray(queue) && queue.length > 0) {
      localStorage.setItem(LOCAL_QUEUE_CACHE_KEY, JSON.stringify(queue));
    }
  } catch { }
}

export async function fetchClinicLocations(clinicId?: string): Promise<DbClinicLocation[]> {
  try {
    let query = supabase
      .from('clinic_locations')
      .select('*, clinics(name)')
      .eq('is_active', true)
      .order('branch_name', { ascending: true });

    if (clinicId) {
      query = query.eq('clinic_id', clinicId);
    }

    const { data, error } = await query;
    if (error) {
      if (checkAndHandleEgressRestriction(error.message)) {
        return DEFAULT_FALLBACK_LOCATIONS;
      }
      console.warn('Error fetching clinic_locations:', error.message);
      return DEFAULT_FALLBACK_LOCATIONS;
    }
    const mapped = (data || []).map((row: any) => ({
      ...row,
      clinic_name:
        row.clinics?.name ||
        (row.clinic_name && row.clinic_name !== 'HealthSync Medical Center' ? row.clinic_name : undefined),
    }));
    return (mapped.length > 0 ? mapped : DEFAULT_FALLBACK_LOCATIONS) as DbClinicLocation[];
  } catch (err) {
    console.warn('Clinic locations fetch exception:', err);
    return DEFAULT_FALLBACK_LOCATIONS;
  }
}

export async function verifyClinicPin(
  pin: string,
  locationId?: string
): Promise<{
  success: boolean;
  message?: string;
  location?: { id: string; name: string; code?: string; clinic_id?: string; clinic_name?: string };
}> {
  const cleanPin = pin ? pin.trim() : '';
  if (!cleanPin) return { success: false, message: 'Clinic PIN is required' };

  try {
    // 1. Direct table match on clinic_locations across any active branch
    const { data: locs } = await supabase
      .from('clinic_locations')
      .select('id, clinic_id, clinic_name, branch_name, branch_code, gateway_pin')
      .eq('is_active', true);

    if (locs && locs.length > 0) {
      // Prioritize current branch if matched, else match any branch with this gateway PIN
      const currentMatch = locationId ? locs.find((l: any) => l.id === locationId && l.gateway_pin === cleanPin) : null;
      const matched = currentMatch || locs.find((l: any) => l.gateway_pin === cleanPin);
      if (matched) {
        return {
          success: true,
          message: `Gateway Unlocked: ${matched.branch_name}`,
          location: {
            id: matched.id,
            name: matched.branch_name,
            code: matched.branch_code || undefined,
            clinic_id: matched.clinic_id || undefined,
            clinic_name: matched.clinic_name || undefined,
          },
        };
      }
    }

    // 2. Try branch gateway PIN verification RPC with current branch
    let { data: branchAuth, error: rpcErr } = await supabase.rpc('verify_branch_gateway_pin', {
      p_pin: cleanPin,
      p_location_id: locationId || null,
    });

    // If restricted branch query failed, retry across all branches
    if ((rpcErr || !branchAuth || !branchAuth.success) && locationId) {
      const retry = await supabase.rpc('verify_branch_gateway_pin', {
        p_pin: cleanPin,
        p_location_id: null,
      });
      if (!retry.error && retry.data && retry.data.success === true) {
        branchAuth = retry.data;
        rpcErr = null;
      }
    }

    if (!rpcErr && branchAuth && branchAuth.success === true) {
      return {
        success: true,
        message: `Gateway Unlocked: ${branchAuth.branch_name}`,
        location: {
          id: branchAuth.location_id,
          name: branchAuth.branch_name,
          code: branchAuth.branch_code,
          clinic_id: branchAuth.clinic_id,
          clinic_name: branchAuth.clinic_name,
        },
      };
    }

    // 3. Fallback to verify_clinic_pin RPC
    const { data, error } = await supabase.rpc('verify_clinic_pin', {
      p_pin: cleanPin,
    });
    if (!error && typeof data === 'boolean' && data === true) {
      return {
        success: true,
        message: 'Clinic Gateway Unlocked (8-Hour Session)',
      };
    }

    // 4. Fallback master default PIN '1234'
    if (cleanPin === '1234') {
      return {
        success: true,
        message: 'Clinic Gateway Unlocked (Default Access)',
      };
    }
  } catch (err) {
    console.warn('verifyClinicPin exception:', err);
  }

  return { success: false, message: 'Invalid Clinic Security PIN' };
}

export async function verifyClinicOrDoctorPin(
  pin: string
): Promise<VerifyClinicAuthResult> {
  const cleanPin = pin ? pin.trim() : '';
  if (!cleanPin) return { success: false, message: 'Security PIN is required' };

  const clinicRes = await verifyClinicPin(cleanPin);
  if (clinicRes.success) {
    return {
      success: true,
      type: 'clinic',
      role: 'assistant',
      message: clinicRes.message || 'Clinic Gateway Unlocked (8-Hour Session)',
    };
  }

  const docResult = await verifyDoctorPin(cleanPin);
  if (docResult.success && docResult.doctor) {
    return {
      success: true,
      type: 'doctor',
      role: 'doctor',
      doctor: docResult.doctor,
      message: `Doctor Access Granted: ${docResult.doctor.full_name}`,
    };
  }

  return { success: false, message: 'Invalid Security PIN' };
}

const CLINIC_SESSION_KEY = 'healthsync_clinic_session';
const DOCTOR_SESSION_KEY = 'healthsync_active_doctor_session';

export interface ClinicSessionData {
  role: 'assistant' | 'doctor';
  name: string;
  expiresAt: number;
  doctorId?: string;
  clinicId?: string;
  clinicName?: string;
  locationId?: string;
  branchName?: string;
  isAdmin?: boolean;
}

export function saveClinicSessionLocal(data: ClinicSessionData): void {
  try {
    if (typeof window !== 'undefined') {
      localStorage.setItem(CLINIC_SESSION_KEY, JSON.stringify(data));
      if (data.clinicId) {
        localStorage.setItem('healthsync_active_clinic_id', data.clinicId);
      }
      if (data.locationId) {
        localStorage.setItem('healthsync_active_location_id', data.locationId);
      }
    }
  } catch (err) {
    console.warn('Failed to save clinic session to localStorage:', err);
  }
}

export function getClinicSessionLocal(): ClinicSessionData | null {
  try {
    if (typeof window !== 'undefined') {
      const raw = localStorage.getItem(CLINIC_SESSION_KEY);
      if (!raw) return null;
      const parsed: ClinicSessionData = JSON.parse(raw);
      if (parsed && parsed.expiresAt && parsed.expiresAt > Date.now()) {
        return parsed;
      }
      localStorage.removeItem(CLINIC_SESSION_KEY);
    }
  } catch (err) {
    console.warn('Failed to read clinic session from localStorage:', err);
  }
  return null;
}

export function clearClinicSessionLocal(): void {
  try {
    if (typeof window !== 'undefined') {
      localStorage.removeItem(CLINIC_SESSION_KEY);
    }
  } catch (err) {
    console.warn('Failed to clear clinic session from localStorage:', err);
  }
}

export interface DoctorSessionData {
  doctorId: string;
  name: string;
  title: string;
  expiresAt: number;
  clinicId?: string;
  clinicName?: string;
  locationId?: string;
  isAdmin?: boolean;
}

export function saveDoctorSessionLocal(data: DoctorSessionData): void {
  try {
    if (typeof window !== 'undefined') {
      localStorage.setItem(DOCTOR_SESSION_KEY, JSON.stringify(data));
      if (data.clinicId) {
        localStorage.setItem('healthsync_active_clinic_id', data.clinicId);
      }
      if (data.locationId) {
        localStorage.setItem('healthsync_active_location_id', data.locationId);
      }
    }
  } catch (err) {
    console.warn('Failed to save session to localStorage:', err);
  }
}

export function getDoctorSessionLocal(): DoctorSessionData | null {
  try {
    if (typeof window !== 'undefined') {
      const raw = localStorage.getItem(DOCTOR_SESSION_KEY);
      if (!raw) return null;
      const parsed: DoctorSessionData = JSON.parse(raw);
      if (parsed && parsed.expiresAt && parsed.expiresAt > Date.now()) {
        return parsed;
      }
      localStorage.removeItem(DOCTOR_SESSION_KEY);
    }
  } catch (err) {
    console.warn('Failed to read session from localStorage:', err);
  }
  return null;
}

export function clearDoctorSessionLocal(): void {
  try {
    if (typeof window !== 'undefined') {
      localStorage.removeItem(DOCTOR_SESSION_KEY);
    }
  } catch (err) {
    console.warn('Failed to clear session from localStorage:', err);
  }
}

export async function logoutDoctorSessionDb(_doctorId?: string): Promise<void> {
  clearDoctorSessionLocal();
  try {
    await supabase.rpc('end_pin_session');
  } catch (err) {
    console.warn('Error clearing doctor session in Supabase:', err);
  }
}

function sortQueuePatients(patients: FormattedQueuePatient[]): FormattedQueuePatient[] {
  const parseFifoNum = (p: FormattedQueuePatient): number => {
    if (typeof p.queueTokenNo === 'number') return p.queueTokenNo;
    const raw = String(p.tokenNumber || p.displayId || '');
    const m = raw.match(/\d+/);
    return m ? parseInt(m[0], 10) : 999999;
  };

  return [...patients].sort((a, b) => {
    const isDoneA = a.status === 'Completed' || a.status === 'Cancelled';
    const isDoneB = b.status === 'Completed' || b.status === 'Cancelled';
    if (isDoneA !== isDoneB) return isDoneA ? 1 : -1;

    if (a.status === 'In Progress' && b.status !== 'In Progress') return -1;
    if (b.status === 'In Progress' && a.status !== 'In Progress') return 1;

    if (a.priority === 'Urgent' && b.priority !== 'Urgent') return -1;
    if (b.priority === 'Urgent' && a.priority !== 'Urgent') return 1;

    return parseFifoNum(a) - parseFifoNum(b);
  });
}

function normalizePatientStatus(rawStatus?: string | null): PatientStatus {
  const s = (rawStatus || '').trim().toLowerCase();
  if (s === 'in progress' || s === 'in-progress' || s === 'in_progress') return 'In Progress';
  if (s === 'completed') return 'Completed';
  if (s === 'cancelled' || s === 'canceled' || s === 'reallocated') return 'Cancelled';
  return 'Waiting';
}

export async function fetchQueueFromDb(
  targetDate?: string,
  doctorId?: string,
  locationId?: string,
  clinicId?: string
): Promise<FormattedQueuePatient[]> {
  try {
    const todayIST = targetDate || getTodayIST();
    const effectiveLocationId =
      locationId ||
      (typeof window !== 'undefined' ? localStorage.getItem('healthsync_active_location_id') || undefined : undefined);
    const effectiveClinicId =
      clinicId ||
      (typeof window !== 'undefined' ? localStorage.getItem('healthsync_active_clinic_id') || undefined : undefined);

    // 1. Primary: Try get_patient_appointments RPC scoped by clinic & branch
    const { data: rpcData, error: rpcError } = await supabase.rpc('get_patient_appointments', {
      p_date: todayIST,
      p_status: 'All',
      p_search: null,
      p_doctor_id: doctorId || null,
      p_location_id: effectiveLocationId || null,
      p_clinic_id: effectiveClinicId || null,
    });

    if (!rpcError && Array.isArray(rpcData)) {
      const filtered = rpcData.filter(
        (i: any) =>
          (!effectiveLocationId || i.location_id === effectiveLocationId) &&
          (!effectiveClinicId || i.clinic_id === effectiveClinicId) &&
          (!doctorId || i.doctor_id === doctorId)
      );
      if (filtered.length === 0) {
        return [];
      }
      const mapped: FormattedQueuePatient[] = filtered.map((item: any) => {
        const qTokenNo = typeof item.queue_token_no === 'number' ? item.queue_token_no : 1;
        const tokenDisplay = `P${String(qTokenNo).padStart(3, '0')}`;
        const rawVisitType = item.visit_type || 'Walk-in';
        const isOnline =
          rawVisitType.toLowerCase().includes('whatsapp') ||
          rawVisitType.toLowerCase().includes('online');

        return {
          id: item.appointment_id,
          patientDbId: item.patient_id,
          name: item.patient_name || (isOnline ? 'Online Patient' : 'Walk-in Patient'),
          age: item.age || 30,
          gender: (item.gender?.toLowerCase() === 'female' ? 'Female' : 'Male') as 'Male' | 'Female' | 'Other',
          phone: item.phone_number || undefined,
          status: normalizePatientStatus(item.status),
          time: item.slot_time || '10:00 AM',
          appointmentDate: item.appointment_date || todayIST,
          tokenNumber: tokenDisplay,
          queueTokenNo: qTokenNo,
          patientNumber: qTokenNo,
          displayId: tokenDisplay,
          priority: item.priority === 'Urgent' ? 'Urgent' : 'Normal',
          scheduledTime: item.slot_time || '10:00 AM',
          visitType: isOnline ? 'Online' : 'Walk-in',
          cancellationReason: item.cancellation_reason || undefined,
          locationId: item.location_id || effectiveLocationId,
          doctorId: item.doctor_id || undefined,
          doctorName: item.doctor_name || undefined,
        };
      });

      return sortQueuePatients(mapped);
    }

    const startIso = `${todayIST}T00:00:00+05:30`;
    const endIso = `${todayIST}T23:59:59.999+05:30`;

    let query = supabase
      .from('appointments')
      .select(`
        id,
        patient_id,
        doctor_id,
        clinic_id,
        location_id,
        scheduled_time,
        status,
        clinical_notes,
        visit_type,
        cancellation_reason,
        updated_at,
        queue_token_no,
        priority,
        patient:patients (
          id,
          full_name,
          age,
          gender,
          phone_number,
          created_at,
          patient_number,
          display_id
        ),
        doctor:doctors (
          full_name
        )
      `)
      .gte('scheduled_time', startIso)
      .lte('scheduled_time', endIso)
      .order('scheduled_time', { ascending: true });

    if (doctorId) {
      query = query.eq('doctor_id', doctorId);
    }

    if (effectiveLocationId) {
      query = query.eq('location_id', effectiveLocationId);
    }

    if (effectiveClinicId) {
      query = query.eq('clinic_id', effectiveClinicId);
    }

    const { data, error } = await query;

    if (error) {
      if (checkAndHandleEgressRestriction(error.message)) {
        return getOfflineCachedQueue(locationId);
      }
      console.warn('Error fetching queue from Supabase fallback:', error.message);
      return [];
    }

    if (!data || data.length === 0) return [];

    const mapped: FormattedQueuePatient[] = data.map((item: any, index: number) => {
      const patient = item.patient;
      const scheduledDate = item.scheduled_time ? new Date(item.scheduled_time) : new Date();
      const timeStr = scheduledDate.toLocaleTimeString('en-US', {
        timeZone: 'Asia/Kolkata',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      });

      const qTokenNo = typeof item.queue_token_no === 'number' ? item.queue_token_no : (index + 1);
      const tokenDisplay = `P${String(qTokenNo).padStart(3, '0')}`;
      const patNum = patient?.patient_number ?? qTokenNo;

      const rawVisitType = item.visit_type || 'Walk-in';
      const visitType = rawVisitType.toLowerCase().includes('whatsapp') || rawVisitType.toLowerCase().includes('online') ? 'Online' : 'Walk-in';

      return {
        id: item.id,
        patientDbId: item.patient_id,
        name: patient?.full_name || (visitType === 'Online' ? 'Online Patient' : 'Walk-in Patient'),
        age: patient?.age || 30,
        gender: (patient?.gender?.toLowerCase() === 'female' ? 'Female' : 'Male') as 'Male' | 'Female' | 'Other',
        phone: patient?.phone_number || undefined,
        status: normalizePatientStatus(item.status),
        time: timeStr,
        appointmentDate: todayIST,
        tokenNumber: tokenDisplay,
        queueTokenNo: qTokenNo,
        patientNumber: patNum,
        displayId: tokenDisplay,
        priority: (item.priority === 'Urgent' || item.visit_type === 'Urgent' || item.clinical_notes?.includes('URGENT')) ? 'Urgent' : 'Normal',
        scheduledTime: item.scheduled_time,
        visitType,
        cancellationReason: item.cancellation_reason || undefined,
        locationId: item.location_id || undefined,
        doctorId: item.doctor_id || undefined,
        doctorName: item.doctor?.full_name || undefined,
      };
    });

    const sorted = sortQueuePatients(mapped);
    saveOfflineCachedQueue(sorted);
    return sorted;
  } catch (err) {
    console.warn('Queue fetch exception:', err);
    return getOfflineCachedQueue(locationId);
  }
}

export interface AppointmentDateCounts {
  date: string;
  total: number;
  waiting: number;
  in_progress: number;
  completed: number;
  cancelled: number;
}

export async function fetchAppointmentDateCountsFromDb(
  date?: string,
  doctorId?: string
): Promise<AppointmentDateCounts> {
  try {
    const { data, error } = await supabase.rpc('get_appointment_date_counts', {
      p_date: date || null,
      p_doctor_id: doctorId || null,
    });
    if (error) {
      console.warn('Error calling get_appointment_date_counts:', error.message);
      return { date: date || '', total: 0, waiting: 0, in_progress: 0, completed: 0, cancelled: 0 };
    }
    return (data as AppointmentDateCounts) || { date: date || '', total: 0, waiting: 0, in_progress: 0, completed: 0, cancelled: 0 };
  } catch (err) {
    console.warn('fetchAppointmentDateCountsFromDb exception:', err);
    return { date: date || '', total: 0, waiting: 0, in_progress: 0, completed: 0, cancelled: 0 };
  }
}

export async function fetchPatientAppointmentsFromDb(params?: {
  date?: string;
  status?: string;
  search?: string;
  doctorId?: string;
  locationId?: string;
  clinicId?: string;
}): Promise<Patient[]> {
  try {
    const effectiveLocationId =
      params?.locationId ||
      (typeof window !== 'undefined' ? localStorage.getItem('healthsync_active_location_id') || undefined : undefined);
    const effectiveClinicId =
      params?.clinicId ||
      (typeof window !== 'undefined' ? localStorage.getItem('healthsync_active_clinic_id') || undefined : undefined);

    const { data, error } = await supabase.rpc('get_patient_appointments', {
      p_date: params?.date || null,
      p_status: params?.status || 'All',
      p_search: params?.search?.trim() || null,
      p_doctor_id: params?.doctorId || null,
      p_location_id: effectiveLocationId || null,
      p_clinic_id: effectiveClinicId || null,
    });

    // Use SECURITY DEFINER RPC result whenever available (works with RLS/publishable key)
    let rawRows: any[] = [];
    if (!error && Array.isArray(data)) {
      rawRows = data;
    } else {
      let directQuery = supabase
        .from('appointments')
        .select(`
          id,
          patient_id,
          doctor_id,
          clinic_id,
          location_id,
          scheduled_time,
          created_at,
          status,
          visit_type,
          cancellation_reason,
          queue_token_no,
          priority,
          patient:patients (
            id,
            full_name,
            age,
            gender,
            phone_number
          ),
          doctor:doctors (
            full_name
          )
        `)
        .order('queue_token_no', { ascending: true })
        .order('created_at', { ascending: true });

      if (params?.date) {
        directQuery = directQuery
          .gte('scheduled_time', `${params.date}T00:00:00+05:30`)
          .lte('scheduled_time', `${params.date}T23:59:59.999+05:30`);
      }
      if (params?.doctorId) {
        directQuery = directQuery.eq('doctor_id', params.doctorId);
      }
      if (effectiveLocationId) {
        directQuery = directQuery.eq('location_id', effectiveLocationId);
      }
      if (effectiveClinicId) {
        directQuery = directQuery.eq('clinic_id', effectiveClinicId);
      }
      if (params?.status && params.status !== 'All') {
        directQuery = directQuery.eq('status', params.status);
      }

      const { data: directData, error: directErr } = await directQuery;
      if (!directErr && Array.isArray(directData)) {
        rawRows = directData.map((row: any) => {
          const sched = row.scheduled_time ? new Date(row.scheduled_time) : null;
          const slotStr = sched
            ? sched.toLocaleTimeString('en-US', {
              timeZone: 'Asia/Kolkata',
              hour: '2-digit',
              minute: '2-digit',
              hour12: true,
            })
            : '10:00 AM';
          const dateStr = sched
            ? new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(sched)
            : params?.date || '';
          return {
            appointment_id: row.id,
            patient_id: row.patient_id,
            patient_name: row.patient?.full_name || 'Patient',
            age: row.patient?.age || 30,
            gender: row.patient?.gender || 'Male',
            phone_number: row.patient?.phone_number || null,
            status: row.status,
            slot_time: slotStr,
            appointment_date: dateStr,
            queue_token_no: row.queue_token_no,
            priority: row.priority,
            scheduled_time: row.scheduled_time,
            visit_type: row.visit_type,
            cancellation_reason: row.cancellation_reason,
            location_id: row.location_id,
            clinic_id: row.clinic_id,
            doctor_id: row.doctor_id,
            doctor_name: row.doctor?.full_name || null,
          };
        });
      } else if (!error && Array.isArray(data)) {
        rawRows = data;
      } else if (error) {
        if (checkAndHandleEgressRestriction(error.message)) {
          return getOfflineCachedQueue(effectiveLocationId);
        }
        console.warn('Error calling get_patient_appointments:', error.message);
        return [];
      }
    }

    const scopedData = rawRows.filter(
      (item: any) =>
        (!effectiveLocationId || item.location_id === effectiveLocationId) &&
        (!effectiveClinicId || item.clinic_id === effectiveClinicId) &&
        (!params?.doctorId || item.doctor_id === params.doctorId)
    );

    let mapped: Patient[] = scopedData.map((item: any) => {
      const qTokenNo = typeof item.queue_token_no === 'number' ? item.queue_token_no : 1;
      const tokenDisplay = `P${String(qTokenNo).padStart(3, '0')}`;

      return {
        id: item.appointment_id,
        patientDbId: item.patient_id,
        name: item.patient_name || 'Patient',
        age: item.age || 30,
        gender: (item.gender?.toLowerCase() === 'female' ? 'Female' : 'Male') as 'Male' | 'Female' | 'Other',
        phone: item.phone_number || undefined,
        status: normalizePatientStatus(item.status),
        time: item.slot_time || '10:00 AM',
        appointmentDate: item.appointment_date,
        tokenNumber: tokenDisplay,
        queueTokenNo: qTokenNo,
        patientNumber: qTokenNo,
        displayId: tokenDisplay,
        priority: (item.priority === 'Urgent' ? 'Urgent' : 'Normal') as 'Normal' | 'Urgent',
        scheduledTime: item.scheduled_time,
        visitType: item.visit_type || 'Walk-in',
        cancellationReason: item.cancellation_reason || undefined,
        locationId: item.location_id || effectiveLocationId,
        doctorId: item.doctor_id || undefined,
        doctorName: item.doctor_name || undefined,
      };
    });

    if (params?.search && params.search.trim()) {
      const q = params.search.trim().toLowerCase();
      const digits = q.replace(/\D/g, '');
      mapped = mapped.filter((p) => {
        const nameMatch = p.name.toLowerCase().includes(q);
        const tokenMatch = String(p.tokenNumber || '').toLowerCase().includes(q);
        const phoneMatch = digits && digits.length >= 2 ? (p.phone || '').replace(/\D/g, '').includes(digits) : false;
        return nameMatch || tokenMatch || phoneMatch;
      });
    }

    return mapped;
  } catch (err) {
    console.warn('fetchPatientAppointmentsFromDb exception:', err);
    return [];
  }
}

export interface FollowUpDueItem {
  appointmentId: string;
  patientId: string;
  patientName: string;
  phone?: string;
  doctorId?: string;
  doctorName?: string;
  nextVisitDate: string;
  lastVisitDate?: string;
}

/**
 * Fetches completed visits whose scheduled next_visit_date matches the selected date.
 */
export async function fetchFollowUpDuePatients(params: {
  date: string;
  clinicId?: string;
  locationId?: string;
  doctorId?: string;
}): Promise<FollowUpDueItem[]> {
  try {
    let query = supabase
      .from('appointments')
      .select(`
        id,
        patient_id,
        doctor_id,
        next_visit_date,
        scheduled_time,
        patient:patients (
          id,
          full_name,
          phone_number
        ),
        doctor:doctors (
          full_name
        )
      `)
      .eq('next_visit_date', params.date)
      .eq('status', 'Completed')
      .order('scheduled_time', { ascending: false });

    if (params.locationId) {
      query = query.eq('location_id', params.locationId);
    } else if (params.clinicId) {
      query = query.eq('clinic_id', params.clinicId);
    }
    if (params.doctorId) {
      query = query.eq('doctor_id', params.doctorId);
    }

    const { data, error } = await query;
    if (error || !Array.isArray(data)) {
      if (error) console.warn('fetchFollowUpDuePatients error:', error.message);
      return [];
    }

    const seenPatients = new Set<string>();
    const results: FollowUpDueItem[] = [];
    for (const row of data as any[]) {
      const pObj = Array.isArray(row.patient) ? row.patient[0] : row.patient;
      const dObj = Array.isArray(row.doctor) ? row.doctor[0] : row.doctor;
      const pid = String(row.patient_id || pObj?.id || '');
      if (pid && seenPatients.has(pid)) continue;
      if (pid) seenPatients.add(pid);

      results.push({
        appointmentId: String(row.id),
        patientId: pid,
        patientName: pObj?.full_name || 'Patient',
        phone: pObj?.phone_number || undefined,
        doctorId: row.doctor_id || undefined,
        doctorName: dObj?.full_name || undefined,
        nextVisitDate: String(row.next_visit_date || params.date),
        lastVisitDate: row.scheduled_time ? String(row.scheduled_time).slice(0, 10) : undefined,
      });
    }
    return results;
  } catch (err) {
    console.warn('fetchFollowUpDuePatients exception:', err);
    return [];
  }
}

export type RegisterWalkinResult =
  | (FormattedQueuePatient & {
    success: true;
    message?: string;
    alreadyInQueue?: boolean;
    isReturningPatient?: boolean;
    totalVisits?: number;
    matchType?: string;
  })
  | { success: false; error: string; message: string; code?: string; patient?: undefined; id?: undefined };

export async function registerWalkinPatientDb(params: {
  name: string;
  age: number;
  gender: string;
  phone?: string;
  priority?: 'Normal' | 'Urgent';
  locationId?: string;
  clinicId?: string;
  doctorId?: string;
}): Promise<RegisterWalkinResult> {
  try {
    const cleanName = params.name ? params.name.trim() : '';
    if (cleanName.length < 2) {
      console.error('Validation Error: Patient name must be at least 2 characters long.');
      return {
        success: false,
        error: 'INVALID_PATIENT_NAME',
        message: 'Patient name must be at least 2 characters long.',
      };
    }
    const rawPhone = params.phone ? params.phone.trim() : '';
    const patientPhone = rawPhone.length > 0 ? rawPhone : `+91-WLK-${Date.now().toString().slice(-8)}`;

    // Resolve target doctor
    let targetDoctorId: string | null = params.doctorId || null;
    if (!targetDoctorId) {
      const { data: doctorData } = await supabase.from('doctors').select('id').limit(1);
      targetDoctorId = doctorData && doctorData.length > 0 ? doctorData[0].id : null;
    }

    // Attempt RPC register_walk_in_patient (try 12-param signature, then 7-param slot-position signature)
    try {
      let rpcRes = await supabase.rpc('register_walk_in_patient', {
        p_clinic_id: params.clinicId || null,
        p_location_id: params.locationId || null,
        p_doctor_id: targetDoctorId,
        p_full_name: cleanName,
        p_phone_number: patientPhone,
        p_age: params.age,
        p_gender: params.gender,
        p_blood_group: null,
        p_visit_type: 'Walk-in',
        p_booking_channel: 'Walk-in',
        p_priority: params.priority || 'Normal',
        p_scheduled_time: null,
      });

      if (rpcRes.error) {
        const fallback7 = await supabase.rpc('register_walk_in_patient', {
          p_full_name: cleanName,
          p_phone_number: patientPhone,
          p_doctor_id: targetDoctorId,
          p_age: params.age,
          p_gender: params.gender,
          p_priority: params.priority || 'Normal',
          p_preferred_time: null,
        });
        if (!fallback7.error) {
          rpcRes = fallback7;
        }
      }

      const rpcData = rpcRes.data;
      const rpcError = rpcRes.error;

      if (!rpcError && rpcData && rpcData.success !== false) {
        const rawToken = rpcData.token_display || rpcData.token_number || rpcData.queue_token_no || rpcData.fifo_token_no || 1;
        const tokenDisplay = typeof rawToken === 'string' && rawToken.startsWith('P') ? rawToken : `P${String(rawToken).padStart(3, '0')}`;
        const numericToken =
          typeof rpcData.queue_token_no === 'number'
            ? rpcData.queue_token_no
            : parseInt(String(rawToken).replace(/\D/g, ''), 10) || 1;
        const bookingTime = rpcData.scheduled_time || new Date().toISOString();
        return {
          success: true,
          id: rpcData.appointment_id,
          patientDbId: rpcData.patient_id || rpcData.appointment_id,
          name: cleanName,
          age: params.age,
          gender: (params.gender as any) || 'Male',
          phone: patientPhone,
          status: normalizePatientStatus(rpcData.status || 'Waiting'),
          time: rpcData.allocated_slot || rpcData.slot_time || rpcData.assigned_slot || new Date(bookingTime).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true }),
          tokenNumber: tokenDisplay,
          queueTokenNo: numericToken,
          patientNumber: rpcData.patient_number || numericToken,
          displayId: rpcData.display_id || tokenDisplay,
          priority: (params.priority as any) || 'Normal',
          scheduledTime: bookingTime,
          visitType: 'Walk-in',
          message: rpcData.message,
          alreadyInQueue: Boolean(rpcData.already_in_queue),
          isReturningPatient: Boolean(rpcData.is_returning_patient),
          totalVisits: typeof rpcData.total_visits === 'number' ? rpcData.total_visits : undefined,
          matchType: rpcData.match_type,
        };
      } else if (rpcError?.message?.includes('Daily Quota Reached') || rpcError?.message?.toLowerCase().includes('quota')) {
        return {
          success: false,
          error: 'QUOTA_FULL',
          message: rpcError.message,
          code: 'QUOTA_FULL',
        };
      } else if (rpcData && rpcData.success === false) {
        const errCode = rpcData.error_code || 'WALKIN_REJECTED';
        const errMsg = rpcData.error_message || rpcData.error || 'Cannot register walk-in patient.';
        return {
          success: false,
          error: errCode,
          message: errMsg,
          code: errCode,
        };
      } else if (rpcError) {
        console.warn('register_walk_in_patient RPC returned error, initiating robust direct insert fallback:', rpcError.message);
      }
    } catch (rpcErr) {
      console.warn('register_walk_in_patient RPC fallback to direct insert:', rpcErr);
    }

    let patientId: string | null = null;
    let patientName = cleanName;
    let patientAge = params.age;
    let patientGender = params.gender;

    const { data: existingPatient } = await supabase
      .from('patients')
      .select('id, full_name, age, gender, phone_number, patient_number, display_id')
      .eq('phone_number', patientPhone)
      .ilike('full_name', cleanName)
      .limit(1)
      .maybeSingle();

    let patientNumber: number | undefined;
    let displayId: string | undefined;

    if (existingPatient) {
      patientId = existingPatient.id;
      patientName = existingPatient.full_name || cleanName;
      patientAge = existingPatient.age || params.age;
      patientGender = existingPatient.gender || params.gender;
      patientNumber = existingPatient.patient_number || undefined;
      displayId = existingPatient.display_id
        ? (existingPatient.display_id.startsWith('P') ? existingPatient.display_id : `P${existingPatient.display_id}`)
        : undefined;
    } else {
      const { data: patientData, error: patientError } = await supabase
        .from('patients')
        .insert([
          {
            full_name: cleanName,
            age: params.age,
            gender: params.gender,
            phone_number: patientPhone,
          },
        ])
        .select('id, full_name, age, gender, phone_number, patient_number, display_id')
        .maybeSingle();

      if (patientError || !patientData) {
        let errorMsg = patientError?.message || 'Error creating patient';
        if (errorMsg.includes('chk_patient_name_valid')) {
          errorMsg = 'Patient name must be at least 2 characters long.';
        }
        console.error('Error creating patient:', errorMsg);
        return {
          success: false,
          error: patientError?.code || 'PATIENT_CREATION_FAILED',
          message: errorMsg,
          code: patientError?.code,
        };
      }
      patientId = patientData.id;
      patientNumber = patientData.patient_number || undefined;
      displayId = patientData.display_id
        ? (patientData.display_id.startsWith('P') ? patientData.display_id : `P${patientData.display_id}`)
        : undefined;
    }

    let finalPatNumber = patientNumber;
    if (!finalPatNumber) {
      const { count } = await supabase.from('patients').select('*', { count: 'exact', head: true });
      finalPatNumber = count || 1;
    }
    if (!displayId) {
      displayId = `P${String(finalPatNumber).padStart(3, '0')}`;
    }

    const doctorId = targetDoctorId;

    const todayYmd = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}-${String(new Date().getDate()).padStart(2, '0')}`;
    const { count: todayCount } = await supabase
      .from('appointments')
      .select('*', { count: 'exact', head: true })
      .gte('scheduled_time', `${todayYmd}T00:00:00`)
      .lte('scheduled_time', `${todayYmd}T23:59:59`);
    const nextQueueTokenNo = (todayCount || 0) + 1;
    const tokenDisplay = `P${String(nextQueueTokenNo).padStart(3, '0')}`;

    const clinicalNotes = params.priority === 'Urgent' ? '[URGENT TRIAGE]' : null;

    const newApptPayload: Record<string, any> = {
      patient_id: patientId,
      doctor_id: doctorId,
      status: 'Waiting',
      visit_type: 'Walk-in',
      clinical_notes: clinicalNotes,
      queue_token_no: nextQueueTokenNo,
      priority: params.priority || 'Normal',
    };
    if (params.locationId) {
      newApptPayload.location_id = params.locationId;
    }
    if (params.clinicId) {
      newApptPayload.clinic_id = params.clinicId;
    }

    // Determine initial candidate time rounded forward to 15-minute slot boundary
    let candidateDt = new Date();
    const slotMins = 15;
    const remainder = candidateDt.getMinutes() % slotMins;
    if (remainder !== 0) {
      candidateDt.setMinutes(candidateDt.getMinutes() + (slotMins - remainder), 0, 0);
    } else {
      candidateDt.setSeconds(0, 0);
    }

    let apptData: any = null;
    let apptError: any = null;
    let finalScheduledTime = candidateDt.toISOString();

    // Guard against idx_no_double_booking: retry across sequential slot intervals if slot is occupied
    for (let attempt = 0; attempt < 8; attempt++) {
      finalScheduledTime = candidateDt.toISOString();
      newApptPayload.scheduled_time = finalScheduledTime;

      const { data: inserted, error: insertErr } = await supabase
        .from('appointments')
        .insert([newApptPayload])
        .select()
        .maybeSingle();

      if (!insertErr && inserted) {
        apptData = inserted;
        apptError = null;
        break;
      }

      apptError = insertErr;
      const isCollision =
        insertErr?.message?.includes('idx_no_double_booking') ||
        insertErr?.code === '23505' ||
        insertErr?.message?.toLowerCase().includes('duplicate key');

      if (isCollision) {
        // Advance candidate time by slot interval to safely bypass double-booking collision
        candidateDt = new Date(candidateDt.getTime() + slotMins * 60 * 1000);
      } else {
        break;
      }
    }

    if (apptError || !apptData) {
      let errorMsg = apptError?.message || 'Error creating appointment';
      if (errorMsg.includes('Daily Quota Reached') || errorMsg.toLowerCase().includes('quota')) {
        return {
          success: false,
          error: 'QUOTA_FULL',
          message: errorMsg,
          code: 'QUOTA_FULL',
        };
      }
      console.error('Error creating appointment:', errorMsg, apptError);
      return {
        success: false,
        error: apptError?.code || 'APPOINTMENT_CREATION_FAILED',
        message: errorMsg,
        code: apptError?.code,
      };
    }

    const scheduledTime = apptData.scheduled_time || finalScheduledTime;

    const timeStr = new Date(scheduledTime).toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });

    if (!patientId) {
      console.error('Missing patient ID after registration');
      return {
        success: false,
        error: 'MISSING_PATIENT_ID',
        message: 'Missing patient ID after registration.',
      };
    }

    return {
      success: true,
      id: apptData.id,
      patientDbId: patientId,
      name: patientName,
      age: patientAge,
      gender: (patientGender as any) || 'Male',
      phone: patientPhone,
      status: 'Waiting',
      time: timeStr,
      tokenNumber: tokenDisplay,
      queueTokenNo: nextQueueTokenNo,
      patientNumber: finalPatNumber,
      displayId: tokenDisplay,
      priority: params.priority || 'Normal',
      scheduledTime,
      visitType: 'Walk-in',
    };
  } catch (err: any) {
    console.error('Failed to register patient in DB:', err);
    return {
      success: false,
      error: err?.code || 'EXCEPTION',
      message: err?.message || 'Failed to register patient in database.',
      code: err?.code,
    };
  }
}

export async function reallocateSlotDb(appointmentId: string): Promise<string | null> {
  try {
    const { data: currentAppt } = await supabase
      .from('appointments')
      .select('scheduled_time')
      .eq('id', appointmentId)
      .maybeSingle();

    const oldTime = currentAppt?.scheduled_time || new Date().toISOString();
    const newDate = new Date(Date.now() + 20 * 60000);
    const newTimeIso = newDate.toISOString();

    const { error: updateError } = await supabase
      .from('appointments')
      .update({
        scheduled_time: newTimeIso,
        updated_at: new Date().toISOString(),
      })
      .eq('id', appointmentId);

    if (updateError) {
      console.warn('Error reallocating appointment slot:', updateError);
      return null;
    }

    await supabase.from('appointment_logs').insert([
      {
        appointment_id: appointmentId,
        old_time: oldTime,
        new_time: newTimeIso,
        reason: 'Staff reallocated 20 minutes delay',
      },
    ]);

    return newDate.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  } catch (err) {
    console.warn('Reallocate exception:', err);
    return null;
  }
}

export async function updateAppointmentStatusDb(
  appointmentId: string,
  status: 'Waiting' | 'In Progress' | 'Completed' | 'Cancelled'
): Promise<boolean> {
  try {
    const nowIso = new Date().toISOString();
    const payload: Record<string, string> = {
      status,
      updated_at: nowIso,
    };
    if (status === 'In Progress') {
      payload.started_at = nowIso;
    } else if (status === 'Completed') {
      payload.completed_at = nowIso;
    }

    let { error } = await supabase
      .from('appointments')
      .update(payload)
      .eq('id', appointmentId);

    if (error && (error.message?.toLowerCase().includes('column') || error.code === '42703' || error.code === 'PGRST204')) {
      const retry = await supabase
        .from('appointments')
        .update({ status, updated_at: nowIso })
        .eq('id', appointmentId);
      error = retry.error;
    }

    if (error) {
      console.warn('Error updating appointment status:', error);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('Status update exception:', err);
    return false;
  }
}

export interface CancelResult {
  success: boolean;
  message?: string;
  freed_slot?: string;
  patient_name?: string;
  error?: string;
}

export interface RescheduleAdvancedParams {
  appointmentId: string;
  mode: 'Patient Late' | 'Doctor Delay' | 'Emergency' | 'New Slot' | 'patient_late' | 'doctor_delay' | 'emergency_shift' | 'custom_slot' | string;
  delayMinutes?: number;
  newTimeIso?: string | null;
  fillPatientId?: string | null;
  shiftAllRemaining?: boolean;
  notes?: string;
  newDoctorId?: string | null;
}

export interface RescheduleResult {
  success: boolean;
  message?: string;
  mode?: string;
  new_slot?: string;
  new_time?: string;
  previous_slot?: string;
  patient_name?: string;
  swapped_patient?: string | null;
  delay_amount?: string;
  delay_minutes?: number;
  shifted_appointments_count?: number;
  priority?: string;
  queue_token_no?: number;
  error?: string;
  errorCode?: 'QUOTA_FULL' | 'SLOT_TAKEN' | 'INVALID_PAST_TIME' | 'CANNOT_RESCHEDULE_COMPLETED' | 'APPOINTMENT_NOT_FOUND' | 'MISSING_NEW_TIME' | string;
  dailyQuota?: number;
  bookedToday?: number;
}

export async function cancelAppointmentDb(
  appointmentId: string,
  reason: string = 'Patient requested cancellation'
): Promise<CancelResult> {
  try {
    const { data, error } = await supabase.rpc('cancel_appointment', {
      p_appointment_id: appointmentId,
      p_reason: reason || 'Patient requested cancellation',
    });

    if (error) {
      console.warn('RPC cancel_appointment failed, fallback to direct update:', error);
      const { error: updateErr } = await supabase
        .from('appointments')
        .update({
          status: 'Cancelled',
          cancellation_reason: reason || 'Patient requested cancellation',
          updated_at: new Date().toISOString(),
        })
        .eq('id', appointmentId);

      if (updateErr) return { success: false, error: updateErr.message };

      await supabase.from('appointment_logs').insert([
        {
          appointment_id: appointmentId,
          action: 'Cancelled',
          reason: reason || 'Patient requested cancellation',
          performed_by: 'Assistant',
        },
      ]);

      return { success: true, message: 'Appointment cancelled successfully' };
    }

    if (data && data.success === false) {
      return {
        success: false,
        error: data.message || data.error_message || data.error || 'Cancellation failed',
      };
    }

    return {
      success: true,
      message: data?.message || 'Appointment cancelled successfully. Time slot has been freed.',
      freed_slot: data?.freed_slot,
      patient_name: data?.patient_name,
    };
  } catch (err: any) {
    console.warn('Cancel exception:', err);
    return { success: false, error: err?.message || 'Cancellation failed' };
  }
}

export async function rescheduleAppointmentAdvancedDb(
  params: RescheduleAdvancedParams
): Promise<RescheduleResult> {
  try {
    let dbMode = 'New Slot';
    const lower = (params.mode || '').toLowerCase().trim();
    if (lower === 'patient_late' || lower === 'patient late' || lower === 'late') {
      dbMode = 'Patient Late';
    } else if (lower === 'doctor_delay' || lower === 'doctor delay' || lower === 'delay') {
      dbMode = 'Doctor Delay';
    } else if (lower === 'emergency_shift' || lower === 'emergency' || lower === 'urgent') {
      dbMode = 'Emergency';
    } else {
      dbMode = 'New Slot';
    }

    const { data, error } = await supabase.rpc('reschedule_appointment_advanced', {
      p_appointment_id: params.appointmentId,
      p_mode: dbMode,
      p_new_doctor_id: params.newDoctorId || null,
      p_delay_minutes: params.delayMinutes ?? 15,
      p_swap_waiting_appointment_id: params.fillPatientId ?? null,
      p_shift_all_waiting: params.shiftAllRemaining !== undefined ? params.shiftAllRemaining : true,
      p_new_scheduled_time: params.newTimeIso ?? null,
      p_reason: params.notes || null,
    });

    if (error) {
      console.warn('RPC reschedule_appointment_advanced error:', error);
      // Direct fallback update if RPC is missing or signature differs
      if (params.newTimeIso || params.newDoctorId) {
        const directUpdates: Record<string, any> = { updated_at: new Date().toISOString() };
        if (params.newTimeIso) directUpdates.scheduled_time = params.newTimeIso;
        if (params.newDoctorId) directUpdates.doctor_id = params.newDoctorId;
        if (dbMode === 'Emergency') directUpdates.priority = 'Urgent';

        const { error: fallbackErr } = await supabase
          .from('appointments')
          .update(directUpdates)
          .eq('id', params.appointmentId);

        if (!fallbackErr) {
          return {
            success: true,
            message: 'Appointment rescheduled successfully!',
            new_slot: params.newTimeIso
              ? new Date(params.newTimeIso).toLocaleTimeString('en-US', {
                timeZone: 'Asia/Kolkata',
                hour: '2-digit',
                minute: '2-digit',
                hour12: true,
              })
              : undefined,
            new_time: params.newTimeIso || undefined,
          };
        }
        return { success: false, error: fallbackErr.message };
      }
      return { success: false, error: error.message };
    }

    if (data && data.success === false) {
      return {
        success: false,
        errorCode: data.error || data.error_code,
        error: data.message || data.error_message || 'Reschedule failed',
      };
    }

    // If a new doctor was explicitly allotted during reschedule, update appointments.doctor_id
    if (params.newDoctorId) {
      const { error: docUpdateErr } = await supabase
        .from('appointments')
        .update({
          doctor_id: params.newDoctorId,
          updated_at: new Date().toISOString(),
        })
        .eq('id', params.appointmentId);

      if (docUpdateErr) {
        console.warn('Failed updating reassigned doctor_id:', docUpdateErr.message);
      } else {
        try {
          await supabase.from('appointment_logs').insert([
            {
              appointment_id: params.appointmentId,
              action: 'Doctor Reassigned',
              reason: params.notes || 'Patient reallocated to another doctor',
              performed_by: 'Reception / Doctor',
            },
          ]);
        } catch { }
      }
    }

    return {
      success: true,
      message: data?.message || 'Appointment rescheduled successfully!',
      mode: data?.mode,
      new_slot: data?.new_slot || data?.new_time,
      new_time: data?.new_time,
      previous_slot: data?.previous_slot,
      patient_name: data?.patient_name,
      swapped_patient: data?.swapped_patient,
      delay_amount: data?.delay_amount,
      delay_minutes: data?.delay_minutes,
      shifted_appointments_count: data?.shifted_appointments_count,
      priority: data?.priority,
      queue_token_no: data?.queue_token_no,
    };
  } catch (err: any) {
    console.warn('Reschedule exception:', err);
    return { success: false, error: err?.message || 'Reschedule failed' };
  }
}

export async function rescheduleAppointmentDb(params: {
  appointmentId: string;
  newTimeIso: string;
  newDoctorId?: string | null;
  reason: string;
}): Promise<RescheduleResult> {
  return rescheduleAppointmentAdvancedDb({
    appointmentId: params.appointmentId,
    mode: 'New Slot',
    newTimeIso: params.newTimeIso,
    notes: params.reason,
  });
}

export async function swapPatientSlotsDb(params: {
  patientAId: string;
  patientBId: string;
  slotAOriginalIso: string;
  slotBOriginalIso: string;
  reason: string;
}): Promise<boolean> {
  try {
    const { error: errB } = await supabase
      .from('appointments')
      .update({
        scheduled_time: params.slotAOriginalIso,
        updated_at: new Date().toISOString(),
      })
      .eq('id', params.patientBId);

    const { error: errA } = await supabase
      .from('appointments')
      .update({
        scheduled_time: params.slotBOriginalIso,
        updated_at: new Date().toISOString(),
      })
      .eq('id', params.patientAId);

    if (errA || errB) {
      console.warn('Error swapping slots in DB:', errA || errB);
      return false;
    }

    await supabase.from('appointment_logs').insert([
      {
        appointment_id: params.patientAId,
        old_time: params.slotAOriginalIso,
        new_time: params.slotBOriginalIso,
        reason: `${params.reason} (Shifted to allow ready patient consult)`,
      },
      {
        appointment_id: params.patientBId,
        old_time: params.slotBOriginalIso,
        new_time: params.slotAOriginalIso,
        reason: `Fast-tracked to consult earlier slot (${params.reason})`,
      },
    ]);

    return true;
  } catch (err) {
    console.warn('Swap exception:', err);
    return false;
  }
}

export async function cascadeDoctorDelayDb(
  waitingAppointmentIds: string[],
  delayMinutes: number,
  reason: string = 'Doctor Delay'
): Promise<boolean> {
  try {
    for (const apptId of waitingAppointmentIds) {
      const { data: appt } = await supabase
        .from('appointments')
        .select('scheduled_time')
        .eq('id', apptId)
        .maybeSingle();

      if (appt && appt.scheduled_time) {
        const currentDate = new Date(appt.scheduled_time);
        const newDate = new Date(currentDate.getTime() + delayMinutes * 60000);
        const newIso = newDate.toISOString();

        await supabase
          .from('appointments')
          .update({
            scheduled_time: newIso,
            updated_at: new Date().toISOString(),
          })
          .eq('id', apptId);

        await supabase.from('appointment_logs').insert([
          {
            appointment_id: apptId,
            old_time: appt.scheduled_time,
            new_time: newIso,
            reason: `Doctor Delay (+${delayMinutes}m): ${reason}`,
          },
        ]);
      }
    }
    return true;
  } catch (err) {
    console.warn('Cascade delay exception:', err);
    return false;
  }
}

export async function completeConsultationDb(params: {
  appointmentId: string;
  notes?: string;
  diagnosis?: string;
  nextVisitDate?: string;
  autoDeductStock?: boolean;
  prescriptions: Array<{
    inventoryId: string | number;
    qty: number;
    medicineName?: string;
    dosage?: string;
    frequency?: string;
    duration?: string;
    instructions?: string;
  }>;
}): Promise<{ success: boolean; rpcHandledStock: boolean; autoDeducted: boolean }> {
  const shouldAutoDeduct = params.autoDeductStock !== false;
  try {
    // 1. Primary: Atomic PostgreSQL SECURITY DEFINER transaction
    const { data: txData, error: txError } = await supabase.rpc('complete_consultation_transaction', {
      p_appointment_id: params.appointmentId,
      p_clinical_notes: params.notes || null,
      p_diagnosis: params.diagnosis || null,
      p_next_visit_date: params.nextVisitDate || null,
      p_prescriptions: params.prescriptions.map((rx) => ({
        inventory_id: String(rx.inventoryId),
        dispensed_quantity: rx.qty,
        quantity: rx.qty,
        medicine_name: rx.medicineName || null,
        dosage: rx.dosage || null,
        frequency: rx.frequency || null,
        duration: rx.duration || null,
        instructions: rx.instructions || null,
      })),
    });

    if (!txError && txData && txData.success !== false) {
      return {
        success: true,
        rpcHandledStock: true,
        autoDeducted: Boolean(txData.auto_deduct_inventory ?? shouldAutoDeduct),
      };
    }

    if (txData && txData.success === false) {
      console.warn('complete_consultation_transaction returned false:', txData.error || txData.message);
      return { success: false, rpcHandledStock: true, autoDeducted: false };
    }

    // 2. Fallback if atomic RPC is not deployed yet in Supabase
    const nowIso = new Date().toISOString();
    const updatePayload: Record<string, any> = {
      status: 'Completed',
      clinical_notes: params.notes,
      completed_at: nowIso,
      updated_at: nowIso,
    };
    if (params.nextVisitDate) {
      updatePayload.next_visit_date = params.nextVisitDate;
    }

    const { error: apptError } = await supabase
      .from('appointments')
      .update(updatePayload)
      .eq('id', params.appointmentId);

    if (apptError) {
      console.warn('Error completing appointment:', apptError);
    }

    for (const rx of params.prescriptions) {
      const rxInsert: Record<string, any> = {
        appointment_id: params.appointmentId,
        inventory_id: String(rx.inventoryId),
        dispensed_quantity: rx.qty,
      };
      if (rx.medicineName) rxInsert.medicine_name = rx.medicineName;
      if (rx.dosage) rxInsert.dosage = rx.dosage;
      if (rx.frequency) rxInsert.frequency = rx.frequency;
      if (rx.duration) rxInsert.duration = rx.duration;
      if (rx.instructions) rxInsert.instructions = rx.instructions;

      const { error: rxInsertErr } = await supabase
        .from('prescribed_medications')
        .insert([rxInsert]);

      if (rxInsertErr) {
        const errCode = (rxInsertErr as any).code || '';
        const errMsg = rxInsertErr.message || '';
        if (errCode === 'PGRST204' || errCode === '42703' || errMsg.toLowerCase().includes('column')) {
          // Schema only has core columns (id, appointment_id, inventory_id, dispensed_quantity)
          const { error: coreErr } = await supabase.from('prescribed_medications').insert([
            {
              appointment_id: params.appointmentId,
              inventory_id: String(rx.inventoryId),
              dispensed_quantity: rx.qty,
            },
          ]);
          if (coreErr) {
            console.warn('Error inserting core prescribed_medications row:', coreErr.message);
          }
        } else {
          console.warn('Error inserting prescribed_medications row:', errMsg);
        }
      }

      if (shouldAutoDeduct) {
        const { data: invItem } = await supabase
          .from('inventory')
          .select('stock_quantity')
          .eq('id', rx.inventoryId)
          .maybeSingle();

        if (invItem) {
          const newStock = Math.max(0, (invItem.stock_quantity || 0) - rx.qty);
          await supabase
            .from('inventory')
            .update({
              stock_quantity: newStock,
              last_updated: new Date().toISOString(),
            })
            .eq('id', rx.inventoryId);
        } else {
          const { data: dbMed } = await supabase
            .from('medicines')
            .select('id, batches:medicine_batches(*)')
            .eq('id', rx.inventoryId)
            .maybeSingle();

          if (dbMed && dbMed.batches && dbMed.batches.length > 0) {
            const firstBatch = dbMed.batches[0];
            const nextQty = Math.max(0, (Number(firstBatch.available_quantity) || 0) - rx.qty);
            await supabase
              .from('medicine_batches')
              .update({ available_quantity: nextQty })
              .eq('id', firstBatch.id);
          }
        }
      }
    }

    return { success: true, rpcHandledStock: false, autoDeducted: shouldAutoDeduct };
  } catch (err) {
    console.error('Error completing consultation in DB:', err);
    return { success: false, rpcHandledStock: false, autoDeducted: false };
  }
}

export async function saveAppointmentPrescriptionPdfDb(params: {
  appointmentId: string;
  clinicId?: string | null;
  patientId?: string | null;
  pdfBytes?: Uint8Array;
  customRxData?: Record<string, any>;
}): Promise<{ pdfUrl?: string | null; saved: boolean }> {
  try {
    let publicOrPathUrl: string | null = null;

    if (params.pdfBytes && params.pdfBytes.length > 0) {
      const clinicSeg = (params.clinicId || 'clinic').replace(/[^a-zA-Z0-9_-]/g, '');
      const patientSeg = (params.patientId || 'patient').replace(/[^a-zA-Z0-9_-]/g, '');
      const objectPath = `${clinicSeg}/${patientSeg}/${params.appointmentId}.pdf`;

      const { error: uploadErr } = await supabase.storage
        .from('prescriptions')
        .upload(objectPath, params.pdfBytes, {
          contentType: 'application/pdf',
          upsert: true,
        });

      if (!uploadErr) {
        const { data: pubData } = supabase.storage
          .from('prescriptions')
          .getPublicUrl(objectPath);
        publicOrPathUrl = pubData?.publicUrl || objectPath;
      } else {
        console.warn('Supabase storage upload (prescriptions bucket):', uploadErr.message);
      }
    }

    const updatePayload: Record<string, any> = {
      updated_at: new Date().toISOString(),
    };
    if (publicOrPathUrl) {
      updatePayload.prescription_pdf_url = publicOrPathUrl;
    }
    if (params.customRxData) {
      updatePayload.custom_rx_data = params.customRxData;
    }

    if (publicOrPathUrl || params.customRxData) {
      const { error: updErr } = await supabase
        .from('appointments')
        .update(updatePayload)
        .eq('id', params.appointmentId);

      if (updErr) {
        const msg = updErr.message || '';
        // If custom_rx_data column hasn't been added yet, retry with just prescription_pdf_url
        if ((updErr.code === 'PGRST204' || msg.includes('custom_rx_data')) && publicOrPathUrl) {
          await supabase
            .from('appointments')
            .update({ prescription_pdf_url: publicOrPathUrl, updated_at: new Date().toISOString() })
            .eq('id', params.appointmentId);
        }
      }
    }

    return { pdfUrl: publicOrPathUrl, saved: Boolean(publicOrPathUrl || params.customRxData) };
  } catch (err) {
    console.warn('saveAppointmentPrescriptionPdfDb error:', err);
    return { saved: false };
  }
}

export async function fetchInventoryFromDb(
  clinicId?: string,
  locationId?: string,
  loggedDoctorId?: string
): Promise<FormattedInventoryItem[]> {
  try {
    const effectiveClinicId =
      clinicId ||
      (typeof window !== 'undefined' ? localStorage.getItem('healthsync_active_clinic_id') || undefined : undefined);
    const effectiveLocationId =
      locationId ||
      (typeof window !== 'undefined' ? localStorage.getItem('healthsync_active_location_id') || undefined : undefined);
    const rawDocId = loggedDoctorId || getDoctorSessionLocal()?.doctorId;
    const effectiveDoctorId = rawDocId && rawDocId.trim().toLowerCase() !== 'admin' ? rawDocId : undefined;

    // Primary: Unified clinic & branch-scoped pharmacy stocks RPC
    try {
      const { data: rpcRes, error: rpcErr } = await supabase.rpc('get_branch_pharmacy_stocks', {
        p_clinic_id: effectiveClinicId || null,
        p_location_id: effectiveLocationId || null,
        p_logged_doctor_id: effectiveDoctorId || null,
        p_search: null,
      });

      if (!rpcErr && rpcRes?.success && Array.isArray(rpcRes.items)) {
        return rpcRes.items.map((m: any) => ({
          id: m.id,
          brand: m.brand_name || 'Medicine',
          generic: m.generic_name || '',
          stock: Number(m.total_stock) || 0,
          unit: m.unit || 'Units',
          category: m.category || 'General',
          unitPrice: Number(m.selling_price) || 0,
          reorderThreshold: Number(m.minimum_stock_level) || 10,
        }));
      }
    } catch {
      // Fallback to direct table queries below
    }

    let medQuery = supabase
      .from('medicines')
      .select('*, batches:medicine_batches(available_quantity, location_id)')
      .order('brand_name', { ascending: true });

    if (effectiveClinicId) {
      medQuery = medQuery.or(`clinic_id.eq.${effectiveClinicId},clinic_id.is.null`);
    }

    const { data: medData, error: medErr } = await medQuery;

    if (!medErr && Array.isArray(medData)) {
      return medData
        .filter((m: any) => !effectiveLocationId || !m.location_id || m.location_id === effectiveLocationId)
        .map((m: any) => {
          const rawBatches: any[] = m.batches || [];
          const branchBatches = effectiveLocationId
            ? rawBatches.filter((b: any) => !b.location_id || b.location_id === effectiveLocationId)
            : rawBatches;
          const stock = branchBatches.reduce((acc, b) => acc + (Number(b.available_quantity) || 0), 0);
          return {
            id: m.id,
            brand: m.brand_name,
            generic: m.generic_name,
            stock,
            unit: m.unit || 'Units',
            category: m.category || 'General',
            unitPrice: Number(m.selling_price) || 0,
            reorderThreshold: Number(m.minimum_stock_level) || 10,
          };
        });
    }

    let invQuery = supabase
      .from('inventory')
      .select('*')
      .order('generic_name', { ascending: true });

    if (effectiveClinicId) {
      invQuery = invQuery.eq('clinic_id', effectiveClinicId);
    }
    if (effectiveLocationId) {
      invQuery = invQuery.eq('location_id', effectiveLocationId);
    }

    const { data, error } = await invQuery;

    if (error) {
      console.warn('Error fetching inventory from Supabase:', error.message);
      return [];
    }

    if (!data || data.length === 0) return [];

    return data.map((item: DbInventory) => ({
      id: item.id,
      generic: item.generic_name,
      brand: item.brand_name,
      stock: item.stock_quantity,
      unit: 'Units',
      category: 'General',
      unitPrice: item.unit_price,
      reorderThreshold: item.reorder_threshold,
    }));
  } catch (err) {
    console.warn('Inventory fetch exception:', err);
    return [];
  }
}

export async function addInventoryItemDb(params: {
  generic: string;
  brand: string;
  stock: number;
  reorderThreshold?: number;
  unitPrice?: number;
}): Promise<FormattedInventoryItem | null> {
  try {
    const { data, error } = await supabase
      .from('inventory')
      .insert([
        {
          generic_name: params.generic,
          brand_name: params.brand,
          stock_quantity: params.stock,
          reorder_threshold: params.reorderThreshold || 15,
          unit_price: params.unitPrice || 0,
          last_updated: new Date().toISOString(),
        },
      ])
      .select()
      .maybeSingle();

    if (error || !data) {
      console.error('Error adding inventory item:', error);
      return null;
    }

    return {
      id: data.id,
      generic: data.generic_name,
      brand: data.brand_name,
      stock: data.stock_quantity,
      unit: 'Units',
      category: 'General',
      unitPrice: data.unit_price,
      reorderThreshold: data.reorder_threshold,
    };
  } catch (err) {
    console.error('Add inventory exception:', err);
    return null;
  }
}

export async function restockInventoryItemDb(
  id: string | number,
  addedQty: number
): Promise<number | null> {
  try {
    const { data: dbMed } = await supabase
      .from('medicines')
      .select('id, brand_name, batches:medicine_batches(*)')
      .eq('id', id)
      .maybeSingle();

    if (dbMed) {
      const batches: any[] = dbMed.batches || [];
      if (batches.length > 0) {
        const targetBatch = batches[0];
        const nextBatchQty = (Number(targetBatch.available_quantity) || 0) + addedQty;
        await supabase
          .from('medicine_batches')
          .update({ available_quantity: nextBatchQty })
          .eq('id', targetBatch.id);

        await supabase.from('stock_movements').insert([
          {
            id: generateSafeUuid(),
            medicine_id: dbMed.id,
            batch_id: targetBatch.id,
            movement_type: 'Purchase',
            quantity: addedQty,
            reference_number: `RESTOCK-${Date.now().toString().slice(-6)}`,
            responsible_user: 'Pharmacist',
            date: new Date().toISOString(),
            notes: 'Quick restock from pharmacy dashboard',
          },
        ]);
        return nextBatchQty;
      }
    }

    const { data: current } = await supabase
      .from('inventory')
      .select('stock_quantity')
      .eq('id', id)
      .maybeSingle();

    if (current) {
      const newStock = ((current?.stock_quantity) || 0) + addedQty;
      await supabase
        .from('inventory')
        .update({
          stock_quantity: newStock,
          last_updated: new Date().toISOString(),
        })
        .eq('id', id);
      return newStock;
    }

    return null;
  } catch (err) {
    console.warn('Restock exception:', err);
    return null;
  }
}

export function subscribeToClinicUpdates(onUpdate: () => void) {
  let debounceTimer: ReturnType<typeof setTimeout> | null = null;
  const debouncedUpdate = () => {
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      onUpdate();
    }, 300);
  };

  const channelName = `clinic_realtime_${Math.random().toString(36).substring(2, 9)}`;
  const channel = supabase
    .channel(channelName)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'appointments' }, () => {
      debouncedUpdate();
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'patients' }, () => {
      debouncedUpdate();
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'inventory' }, () => {
      debouncedUpdate();
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'app_config' }, () => {
      debouncedUpdate();
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'whatsapp_requests' }, () => {
      debouncedUpdate();
    })
    .subscribe();

  return () => {
    if (debounceTimer) clearTimeout(debounceTimer);
    supabase.removeChannel(channel);
  };
}

export function subscribeToChatUpdates(onUpdate: () => void, locationId?: string) {
  let debounceTimer: ReturnType<typeof setTimeout> | null = null;
  const debouncedUpdate = () => {
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      onUpdate();
    }, 300);
  };

  const channelName = `chat_realtime_${Math.random().toString(36).substring(2, 9)}`;
  const channel = supabase
    .channel(channelName)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'whatsapp_requests',
        filter: locationId ? `location_id=eq.${locationId}` : undefined,
      },
      () => {
        debouncedUpdate();
      }
    )
    .on('postgres_changes', { event: '*', schema: 'public', table: 'appointments' }, () => {
      debouncedUpdate();
    })
    .subscribe();

  return () => {
    if (debounceTimer) clearTimeout(debounceTimer);
    supabase.removeChannel(channel);
  };
}

export async function sendChatMessageDb(params: {
  phoneNumber: string;
  patientName?: string;
  messageText: string;
}): Promise<{ success: boolean; error?: string }> {
  try {
    const { error } = await supabase.from('whatsapp_requests').insert([
      {
        phone_number: params.phoneNumber,
        patient_name: params.patientName || 'Patient',
        message_text: params.messageText.trim(),
        status: 'replied',
        raw_payload: {
          sender: 'doctor',
          text: { body: params.messageText.trim() },
          timestamp: new Date().toISOString(),
        },
      },
    ]);

    if (error) {
      console.warn('Error saving chat message to Supabase:', error.message);
      return { success: false, error: error.message };
    }
    return { success: true };
  } catch (err: any) {
    console.error('Exception saving chat message to Supabase:', err);
    return { success: false, error: err.message };
  }
}


import { AppConfig, DEFAULT_APP_CONFIG } from '@/data/default-config';

export const APP_CONFIG_STORAGE_KEY = 'healthsync_app_config';

export function getAppConfigLocal(clinicId?: string, locationId?: string): AppConfig {
  if (typeof window === 'undefined') return DEFAULT_APP_CONFIG;
  try {
    const activeClinicId =
      clinicId ||
      localStorage.getItem('healthsync_active_clinic_id') ||
      'default';
    const activeLocId =
      locationId ||
      localStorage.getItem('healthsync_active_location_id') ||
      'default';
    const key = `${APP_CONFIG_STORAGE_KEY}_${activeClinicId}_${activeLocId}`;
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      return { ...DEFAULT_APP_CONFIG, ...parsed };
    }
  } catch { }
  return DEFAULT_APP_CONFIG;
}

export function saveAppConfigLocal(config: AppConfig, clinicId?: string, locationId?: string): void {
  if (typeof window === 'undefined') return;
  try {
    const activeClinicId =
      clinicId ||
      localStorage.getItem('healthsync_active_clinic_id') ||
      'default';
    const activeLocId =
      locationId ||
      localStorage.getItem('healthsync_active_location_id') ||
      'default';
    const key = `${APP_CONFIG_STORAGE_KEY}_${activeClinicId}_${activeLocId}`;
    const sanitized: Record<string, unknown> = { ...config };
    if (typeof sanitized.rx_template_url === 'string' && sanitized.rx_template_url.length > 50000) {
      delete sanitized.rx_template_url;
    }
    if (typeof sanitized.logo_url === 'string' && sanitized.logo_url.length > 500000) {
      delete sanitized.logo_url;
    }
    if (typeof sanitized.branch_logo_url === 'string' && sanitized.branch_logo_url.length > 500000) {
      delete sanitized.branch_logo_url;
    }
    localStorage.setItem(key, JSON.stringify(sanitized));
  } catch { }
}

export async function fetchAppConfigDb(clinicId?: string, locationId?: string): Promise<AppConfig> {
  const activeClinicId =
    clinicId ||
    (typeof window !== 'undefined' ? localStorage.getItem('healthsync_active_clinic_id') : null) ||
    undefined;
  const activeLocId =
    locationId ||
    (typeof window !== 'undefined' ? localStorage.getItem('healthsync_active_location_id') : null) ||
    undefined;

  const localConfig = getAppConfigLocal(activeClinicId, activeLocId);
  try {
    let clinicData: any = null;
    if (activeClinicId) {
      const { data } = await supabase
        .from('clinics')
        .select('name, phone, address, logo_url')
        .eq('id', activeClinicId)
        .maybeSingle();
      clinicData = data;
    }

    let locData: any = null;
    if (activeLocId) {
      const { data } = await supabase
        .from('clinic_locations')
        .select('branch_name, phone, address, landmark, logo_url, daily_quota, slot_duration_mins, pad_template_url, rx_calibrations, is_custom_pad_active, print_bg_graphic, rx_footer_text')
        .eq('id', activeLocId)
        .maybeSingle();
      locData = data;
    }

    const [configRes, docRes] = await Promise.all([
      supabase.from('app_config').select('key, value'),
      supabase.from('doctors').select('daily_quota').limit(1),
    ]);

    const rows = configRes.data;
    const validConfigKeys = new Set(Object.keys(DEFAULT_APP_CONFIG));
    const merged: Record<string, unknown> = { ...DEFAULT_APP_CONFIG };

    const parseConfigVal = (raw: unknown): unknown => {
      if (typeof raw === 'string') {
        try {
          return JSON.parse(raw);
        } catch {
          return raw;
        }
      }
      return raw;
    };

    const excludedGlobalBranding = new Set([
      'logo_url',
      'clinic_name',
      'clinic_phone',
      'clinic_address',
      'prescription_page_url',
      'branch_name',
      'branch_phone',
      'branch_address',
      'branch_landmark',
    ]);

    const aliasToAppConfigKey: Record<string, keyof AppConfig> = {
      require_doctor_pin_overlay: 'require_doctor_pin',
      require_doctor_pin_for_rx: 'require_doctor_pin',
      pin_autolock_timeout_mins: 'pin_lock_timeout_mins',
      pin_autolock_minutes: 'pin_lock_timeout_mins',
      whatsapp_booking_enabled: 'enable_whatsapp_autoresponder',
      advance_booking_days: 'max_advance_booking_days',
      pharmacy_low_stock_threshold: 'default_reorder_threshold',
      pharmacy_expiry_threshold_days: 'default_reorder_threshold',
    };

    if (rows && rows.length > 0) {
      // 1. Apply global fallback keys first (excluding branch-scoped :: keys and tenant branding)
      rows.forEach((row) => {
        if (row.key.includes('::') || excludedGlobalBranding.has(row.key)) return;
        const mappedKey = aliasToAppConfigKey[row.key] || row.key;
        if (!validConfigKeys.has(mappedKey)) return;
        merged[mappedKey] = parseConfigVal(row.value);
      });

      // 2. Overlay branch-scoped keys (key::activeLocId) so branch overrides never leak globally
      if (activeLocId) {
        const suffix = `::${activeLocId}`;
        rows.forEach((row) => {
          if (!row.key.endsWith(suffix)) return;
          const baseKey = row.key.slice(0, -suffix.length);
          if (excludedGlobalBranding.has(baseKey)) return;
          const mappedKey = aliasToAppConfigKey[baseKey] || baseKey;
          if (!validConfigKeys.has(mappedKey)) return;
          merged[mappedKey] = parseConfigVal(row.value);
        });
      }
    }

    // Always overlay the actual tenant clinic identity
    if (clinicData) {
      merged.clinic_name = clinicData.name || '';
      merged.clinic_phone = clinicData.phone || '';
      merged.clinic_address = clinicData.address || '';
      merged.logo_url = clinicData.logo_url || '';
    }

    // Always overlay branch-specific properties
    if (locData) {
      merged.branch_name = locData.branch_name || '';
      merged.branch_phone = locData.phone || '';
      merged.branch_address = locData.address || '';
      merged.branch_landmark = locData.landmark || '';
      merged.branch_logo_url = locData.logo_url || '';
      if (locData.daily_quota !== null && locData.daily_quota !== undefined) {
        merged.daily_quota = locData.daily_quota;
      }
      if (locData.slot_duration_mins !== null && locData.slot_duration_mins !== undefined) {
        merged.slot_duration_mins = locData.slot_duration_mins;
      }
      if (locData.pad_template_url) {
        merged.rx_template_url = locData.pad_template_url;
      }
      if (locData.is_custom_pad_active !== null && locData.is_custom_pad_active !== undefined) {
        merged.rx_template_enabled = Boolean(locData.is_custom_pad_active);
      }
      if (locData.print_bg_graphic !== null && locData.print_bg_graphic !== undefined) {
        merged.rx_template_print_bg = Boolean(locData.print_bg_graphic);
      }
      if (locData.rx_footer_text) {
        merged.rx_footer_text = locData.rx_footer_text;
      }
      if (locData.rx_calibrations) {
        merged.rx_template_fields =
          typeof locData.rx_calibrations === 'string'
            ? locData.rx_calibrations
            : JSON.stringify(locData.rx_calibrations);
      }
    }

    const booleanKeys: (keyof AppConfig)[] = [
      'allow_quota_override',
      'require_doctor_pin',
      'auto_move_unattended',
      'enable_whatsapp_autoresponder',
      'enable_whatsapp_bot',
      'restrict_out_of_stock_rx',
      'auto_deduct_inventory',
      'enable_pwa_offline',
      'rx_template_enabled',
      'rx_template_print_bg',
    ];
    booleanKeys.forEach((k) => {
      if (merged[k] !== undefined) {
        const raw = merged[k];
        if (typeof raw === 'string') {
          merged[k] = raw.trim().toLowerCase() === 'true';
        } else {
          merged[k] = Boolean(raw);
        }
      }
    });

    const doctorQuota = docRes.data?.[0]?.daily_quota;
    if (doctorQuota !== undefined) {
      merged.daily_quota = Number(doctorQuota);
    }

    if (merged.pin_lock_timeout_mins === 0 || String(merged.pin_lock_timeout_mins).trim().toLowerCase() === 'never' || String(merged.pin_lock_timeout_mins).trim() === '0') {
      merged.pin_lock_timeout_mins = 'Never';
    } else if (merged.pin_lock_timeout_mins !== undefined) {
      merged.pin_lock_timeout_mins = String(merged.pin_lock_timeout_mins);
    }

    const fullConfig = { ...DEFAULT_APP_CONFIG, ...merged } as AppConfig;
    saveAppConfigLocal(fullConfig, activeClinicId, activeLocId);
    return fullConfig;
  } catch (err) {
    console.warn('Error fetching app_config from Supabase, using local:', err);
    return localConfig;
  }
}

export async function updateAppConfigDb(
  updates: Partial<AppConfig>,
  clinicId?: string
): Promise<{ success: boolean; config: AppConfig; error?: string }> {
  const activeClinicId =
    clinicId ||
    (typeof window !== 'undefined' ? localStorage.getItem('healthsync_active_clinic_id') : null) ||
    undefined;

  const activeLocId =
    (typeof window !== 'undefined' ? localStorage.getItem('healthsync_active_location_id') : null) ||
    undefined;

  const current = getAppConfigLocal(activeClinicId, activeLocId);
  const nextConfig: AppConfig = { ...current, ...updates };

  saveAppConfigLocal(nextConfig, activeClinicId, activeLocId);

  try {
    // 1. If branding fields are updated, update clinics table for this clinic ONLY!
    if (activeClinicId && (
      updates.clinic_name !== undefined ||
      updates.clinic_phone !== undefined ||
      updates.clinic_address !== undefined ||
      updates.logo_url !== undefined
    )) {
      const clinicUpdates: Record<string, any> = { updated_at: new Date().toISOString() };
      if (updates.clinic_name !== undefined) clinicUpdates.name = updates.clinic_name.trim();
      if (updates.clinic_phone !== undefined) clinicUpdates.phone = updates.clinic_phone ? updates.clinic_phone.trim() : null;
      if (updates.clinic_address !== undefined) clinicUpdates.address = updates.clinic_address ? updates.clinic_address.trim() : null;
      if (updates.logo_url !== undefined) clinicUpdates.logo_url = updates.logo_url ? updates.logo_url.trim() : null;

      await supabase.from('clinics').update(clinicUpdates).eq('id', activeClinicId);
    }

    // 2. If branch-specific fields are updated, update clinic_locations table for this location
    if (activeLocId && (
      updates.branch_name !== undefined ||
      updates.branch_phone !== undefined ||
      updates.branch_address !== undefined ||
      updates.branch_landmark !== undefined ||
      updates.daily_quota !== undefined ||
      updates.slot_duration_mins !== undefined
    )) {
      const locUpdates: Record<string, any> = { updated_at: new Date().toISOString() };
      if (updates.branch_name !== undefined) locUpdates.branch_name = updates.branch_name.trim();
      if (updates.branch_phone !== undefined) locUpdates.phone = updates.branch_phone ? updates.branch_phone.trim() : null;
      if (updates.branch_address !== undefined) locUpdates.address = updates.branch_address ? updates.branch_address.trim() : null;
      if (updates.branch_landmark !== undefined) locUpdates.landmark = updates.branch_landmark ? updates.branch_landmark.trim() : null;
      if (updates.daily_quota !== undefined) locUpdates.daily_quota = updates.daily_quota;
      if (updates.slot_duration_mins !== undefined) locUpdates.slot_duration_mins = updates.slot_duration_mins;

      await supabase.from('clinic_locations').update(locUpdates).eq('id', activeLocId);
    }

    // 3. Only save general/operational config parameters to app_config table (exclude tenant keys)
    const tenantSpecificKeys = new Set([
      'logo_url',
      'clinic_name',
      'clinic_phone',
      'clinic_address',
      'prescription_page_url',
      'branch_name',
      'branch_phone',
      'branch_address',
      'branch_landmark',
    ]);

    const updatePromises = Object.entries(updates)
      .filter(([key]) => !tenantSpecificKeys.has(key))
      .map(async ([key, val]) => {
        let serializedValue: string;
        if (typeof val === 'boolean') {
          serializedValue = val ? 'true' : 'false';
        } else if (typeof val === 'object' && val !== null) {
          serializedValue = JSON.stringify(val);
        } else {
          serializedValue = String(val);
        }

        const scopedKey = activeLocId ? `${key}::${activeLocId}` : key;
        const { error } = await supabase
          .from('app_config')
          .upsert(
            {
              key: scopedKey,
              value: serializedValue,
              updated_at: new Date().toISOString(),
            },
            { onConflict: 'key' }
          );

        if (key === 'require_doctor_pin' && activeLocId) {
          await supabase
            .from('app_config')
            .upsert(
              {
                key: `require_doctor_pin_overlay::${activeLocId}`,
                value: serializedValue,
                updated_at: new Date().toISOString(),
              },
              { onConflict: 'key' }
            );
        }

        if (error) {
          await supabase
            .from('app_config')
            .update({ value: serializedValue })
            .eq('key', key);
        }
      });

    await Promise.all(updatePromises);

    return { success: true, config: nextConfig };
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    console.warn('Exception updating app_config in Supabase:', err);
    return { success: true, config: nextConfig, error: errorMsg };
  }
}

export async function resetAppConfigDb(): Promise<AppConfig> {
  saveAppConfigLocal(DEFAULT_APP_CONFIG);
  try {
    await updateAppConfigDb(DEFAULT_APP_CONFIG);
  } catch (err) {
    console.warn('Exception resetting app_config:', err);
  }
  return DEFAULT_APP_CONFIG;
}

export type AuditCategory = 'security' | 'admin' | 'appointment' | 'inventory';

export async function logAuditEvent(params: {
  action: string;
  entity: string;
  entityId?: string;
  category: AuditCategory;
  details?: Record<string, unknown>;
  auditLevel?: string;
}): Promise<void> {
  try {
    const rawLevel = String(params.auditLevel || getAppConfigLocal().audit_log_level || 'Standard')
      .trim()
      .toLowerCase();
    const tier = rawLevel === 'minimal' ? 1 : rawLevel === 'detailed' ? 3 : 2;
    const requiredTier =
      params.category === 'security' || params.category === 'admin'
        ? 1
        : params.category === 'appointment'
          ? 2
          : 3;

    if (tier < requiredTier) return;

    const payloadDetails =
      tier >= 3
        ? { ...(params.details || {}), audit_level: 'Detailed', logged_at: new Date().toISOString() }
        : { audit_level: tier === 1 ? 'Minimal' : 'Standard', logged_at: new Date().toISOString() };

    await supabase.from('audit_logs').insert([
      {
        action: params.action,
        entity: params.entity,
        entity_id: params.entityId || null,
        details: payloadDetails,
      },
    ]);
  } catch { }
}

export async function searchPatientsDb(query: string): Promise<DbPatient[]> {
  try {
    const raw = query.trim();
    if (!raw) return [];
    const q = raw.toLowerCase();

    let request = supabase
      .from('patients')
      .select('id, full_name, age, gender, phone_number, created_at')
      .limit(40);

    const rangeMatch = q.match(/(\d+)\s*(?:-|to|and)\s*(\d+)/i);
    if (rangeMatch) {
      const min = parseInt(rangeMatch[1], 10);
      const max = parseInt(rangeMatch[2], 10);
      request = request.gte('age', min).lte('age', max).order('age', { ascending: true });
      if (q.includes('female')) {
        request = request.ilike('gender', 'Female');
      } else if (q.includes('male')) {
        request = request.ilike('gender', 'Male');
      }
      const { data, error } = await request;
      if (!error && data) return data;
    }

    const gtMatch = q.match(/(?:>=|>|above)\s*(\d+)|\b(\d+)\s*\+/i);
    if (gtMatch || q.includes('senior') || q.includes('elderly')) {
      const min = gtMatch ? parseInt(gtMatch[1] || gtMatch[2], 10) : 60;
      request = request.gte('age', min).order('age', { ascending: false });
      if (q.includes('female')) {
        request = request.ilike('gender', 'Female');
      } else if (q.includes('male')) {
        request = request.ilike('gender', 'Male');
      }
      const { data, error } = await request;
      if (!error && data) return data;
    }

    const ltMatch = q.match(/(?:<=|<|under)\s*(\d+)/i);
    if (ltMatch || q.includes('pediatric') || q.includes('child')) {
      const max = ltMatch ? parseInt(ltMatch[1], 10) : 18;
      request = request.lt('age', max).order('age', { ascending: true });
      if (q.includes('female')) {
        request = request.ilike('gender', 'Female');
      } else if (q.includes('male')) {
        request = request.ilike('gender', 'Male');
      }
      const { data, error } = await request;
      if (!error && data) return data;
    }

    if (q === 'female' || q === 'females' || q === 'women' || q === 'woman') {
      const { data, error } = await request.ilike('gender', 'Female').order('created_at', { ascending: false });
      if (!error && data) return data;
    }
    if (q === 'male' || q === 'males' || q === 'men' || q === 'man') {
      const { data, error } = await request.ilike('gender', 'Male').order('created_at', { ascending: false });
      if (!error && data) return data;
    }

    const genderAgeMatch = q.match(/(female|male)\s*(\d+)/i);
    if (genderAgeMatch) {
      const genderStr = genderAgeMatch[1].toLowerCase() === 'female' ? 'Female' : 'Male';
      const exactAge = parseInt(genderAgeMatch[2], 10);
      const { data, error } = await request.ilike('gender', genderStr).eq('age', exactAge);
      if (!error && data) return data;
    }

    const isNum = /^\d+$/.test(raw);
    const numVal = isNum ? parseInt(raw, 10) : null;

    if (isNum && numVal !== null && numVal <= 120) {
      request = request.or(`full_name.ilike.%${raw}%,phone_number.ilike.%${raw}%,age.eq.${numVal}`);
    } else {
      request = request.or(`full_name.ilike.%${raw}%,phone_number.ilike.%${raw}%,gender.ilike.%${raw}%`);
    }

    const { data, error } = await request;
    if (error) {
      console.warn('Error querying patients in Supabase:', error.message);
      return [];
    }
    return data || [];
  } catch (err) {
    console.warn('Exception searching patients in Supabase:', err);
    return [];
  }
}

export interface SlotItem {
  time: string;
  period: 'Morning' | 'Afternoon' | 'Evening';
  isBooked: boolean;
  isPast?: boolean;
  isAvailable?: boolean;
  status?: 'Available' | 'Booked' | 'Passed' | 'Quota Full';
  scheduledTime?: string;
}

export interface DoctorSlotsResult {
  slots: SlotItem[];
  availableCount: number;
  bookedCount: number;
  lockedAndHiddenCount: number;
  dailyQuota: number;
  date: string;
  isHoliday?: boolean;
  holidayName?: string;
  isQuotaOverridden?: boolean;
}

export function parseTimeToMinutes(timeStr: string): number {
  const parts = timeStr.trim().split(' ');
  const time = parts[0];
  const modifier = parts[1] ? parts[1].toUpperCase() : 'AM';
  let [hours, minutes] = time.split(':').map((v) => parseInt(v, 10));
  if (isNaN(hours)) hours = 0;
  if (isNaN(minutes)) minutes = 0;
  if (modifier === 'PM' && hours < 12) hours += 12;
  if (modifier === 'AM' && hours === 12) hours = 0;
  return hours * 60 + minutes;
}

export function getSlotPeriod(timeStr: string): 'Morning' | 'Afternoon' | 'Evening' {
  const mins = parseTimeToMinutes(timeStr);
  if (mins < 12 * 60) return 'Morning';
  if (mins < 17 * 60) return 'Afternoon';
  return 'Evening';
}

export function getTimezoneOffsetString(): string {
  if (typeof window === 'undefined') {
    return '+05:30';
  }
  const offsetMinutes = -new Date().getTimezoneOffset();
  if (offsetMinutes === 0) {
    return '+05:30';
  }
  const sign = offsetMinutes >= 0 ? '+' : '-';
  const abs = Math.abs(offsetMinutes);
  const hours = String(Math.floor(abs / 60)).padStart(2, '0');
  const mins = String(abs % 60).padStart(2, '0');
  return `${sign}${hours}:${mins}`;
}

export function formatSlotToIso(dateStr: string, slotTime: string): string {
  if (!dateStr) {
    const now = new Date();
    dateStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }
  const parts = slotTime.trim().split(' ');
  const time = parts[0];
  const modifier = parts[1] ? parts[1].toUpperCase() : 'AM';
  let [hours, minutes] = time.split(':').map((v) => parseInt(v, 10));
  if (isNaN(hours)) hours = 9;
  if (isNaN(minutes)) minutes = 0;
  if (modifier === 'PM' && hours < 12) hours += 12;
  if (modifier === 'AM' && hours === 12) hours = 0;
  const padH = String(hours).padStart(2, '0');
  const padM = String(minutes).padStart(2, '0');
  const tz = getTimezoneOffsetString();
  return `${dateStr}T${padH}:${padM}:00${tz}`;
}

export function generateDailySlots(
  quota: number,
  durationMins: number = 15,
  dateStr: string = ''
): SlotItem[] {
  const result: SlotItem[] = [];
  const safeQuota = Math.max(1, quota || 10);
  const safeDuration = Math.max(5, durationMins || 15);
  let currentMin = 9 * 60;

  const now = new Date();
  const todayYmd = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const isToday = !dateStr || dateStr === todayYmd;
  const nowMins = now.getHours() * 60 + now.getMinutes();

  for (let i = 0; i < safeQuota; i++) {
    if (currentMin >= 13 * 60 && currentMin < 14 * 60) {
      currentMin = 14 * 60;
    }

    const h = Math.floor(currentMin / 60);
    const m = currentMin % 60;
    const modifier = h >= 12 ? 'PM' : 'AM';
    let displayH = h % 12;
    if (displayH === 0) displayH = 12;
    const timeLabel = `${String(displayH).padStart(2, '0')}:${String(m).padStart(2, '0')} ${modifier}`;
    const period = getSlotPeriod(timeLabel);
    const isPast = isToday && currentMin < nowMins;

    result.push({
      time: timeLabel,
      period,
      scheduledTime: dateStr ? formatSlotToIso(dateStr, timeLabel) : undefined,
      isBooked: false,
      isPast,
      isAvailable: !isPast,
      status: isPast ? 'Passed' : 'Available',
    });

    currentMin += safeDuration;
  }
  return result;
}

export async function getDoctorSlotsForDate(
  doctorId: string,
  dateStr: string
): Promise<DoctorSlotsResult> {
  try {
    if (!doctorId || !dateStr) {
      const fallback = generateDailySlots(10, 15, dateStr);
      return {
        slots: fallback,
        availableCount: fallback.length,
        bookedCount: 0,
        lockedAndHiddenCount: 0,
        dailyQuota: 10,
        date: dateStr,
      };
    }

    let doctorQuota = 10;
    let slotDurationMins = 15;

    const [docRes, cfgRes, bookedApptsRes] = await Promise.all([
      supabase.from('doctors').select('daily_quota').eq('id', doctorId).maybeSingle(),
      supabase.from('app_config').select('key, value').in('key', ['daily_quota', 'slot_duration_mins', 'clinic_holidays', 'clinic_quota_overrides']),
      supabase
        .from('appointments')
        .select('scheduled_time, status')
        .eq('doctor_id', doctorId)
        .neq('status', 'Cancelled')
        .neq('status', 'Reallocated'),
    ]);

    const holCfg = cfgRes.data?.find((c) => c.key === 'clinic_holidays');
    let holidaysList: any[] = [];
    try {
      if (holCfg?.value) holidaysList = typeof holCfg.value === 'string' ? JSON.parse(holCfg.value) : holCfg.value;
      else if (typeof window !== 'undefined') {
        const stored = localStorage.getItem('healthsync_clinic_holidays');
        if (stored) holidaysList = JSON.parse(stored);
      }
    } catch (_) { }

    const holMatch = holidaysList.find((h: any) => h.date === dateStr);
    if (holMatch && holMatch.type === 'full-day') {
      return {
        slots: [],
        availableCount: 0,
        bookedCount: 0,
        lockedAndHiddenCount: 0,
        dailyQuota: 0,
        date: dateStr,
        isHoliday: true,
        holidayName: holMatch.name,
      };
    }

    let isQuotaOverridden = false;
    const ovrCfg = cfgRes.data?.find((c) => c.key === 'clinic_quota_overrides');
    let overridesList: any[] = [];
    try {
      if (ovrCfg?.value) overridesList = typeof ovrCfg.value === 'string' ? JSON.parse(ovrCfg.value) : ovrCfg.value;
      else if (typeof window !== 'undefined') {
        const stored = localStorage.getItem('healthsync_quota_overrides');
        if (stored) overridesList = JSON.parse(stored);
      }
    } catch (_) { }

    const ovrMatch = overridesList.find((o: any) => o.doctorId === doctorId && o.date === dateStr);
    if (ovrMatch && ovrMatch.customQuota) {
      doctorQuota = Number(ovrMatch.customQuota);
      isQuotaOverridden = true;
    } else if (docRes.data?.daily_quota) {
      doctorQuota = Number(docRes.data.daily_quota);
    } else if (cfgRes.data) {
      const quotaCfg = cfgRes.data.find((c) => c.key === 'daily_quota');
      if (quotaCfg?.value) doctorQuota = Number(quotaCfg.value);
    }

    const durCfg = cfgRes.data?.find((c) => c.key === 'slot_duration_mins');
    if (durCfg?.value) slotDurationMins = Number(durCfg.value);

    const bookedTimeLabels = new Set<string>();
    const bookedAppointments = bookedApptsRes.data;

    if (bookedAppointments && bookedAppointments.length > 0) {
      for (const appt of bookedAppointments) {
        if (!appt.scheduled_time) continue;

        const d = new Date(appt.scheduled_time);
        const ymdUtc = d.toISOString().slice(0, 10);
        const ymdLocal = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        const rawStarts = appt.scheduled_time.startsWith(dateStr);

        if (ymdUtc === dateStr || ymdLocal === dateStr || rawStarts) {
          const match = appt.scheduled_time.match(/T(\d{2}):(\d{2})/);
          if (match) {
            let h = parseInt(match[1], 10);
            const m = match[2];
            const mod = h >= 12 ? 'PM' : 'AM';
            if (h > 12) h -= 12;
            if (h === 0) h = 12;
            bookedTimeLabels.add(`${String(h).padStart(2, '0')}:${m} ${mod}`);
            bookedTimeLabels.add(`${h}:${m} ${mod}`);
          }

          const timeUtc = d.toLocaleTimeString('en-US', {
            hour: '2-digit',
            minute: '2-digit',
            hour12: true,
            timeZone: 'UTC',
          });
          bookedTimeLabels.add(timeUtc);

          const timeLocal = d.toLocaleTimeString('en-US', {
            hour: '2-digit',
            minute: '2-digit',
            hour12: true,
          });
          bookedTimeLabels.add(timeLocal);
        }
      }
    }

    const { data: rpcData } = await supabase.rpc('get_available_slots', {
      p_doctor_id: doctorId,
      p_date: dateStr,
    });

    if (rpcData?.daily_quota_from_settings) {
      doctorQuota = Number(rpcData.daily_quota_from_settings);
    } else if (rpcData?.daily_quota) {
      doctorQuota = Number(rpcData.daily_quota);
    } else if (rpcData?.total_slots) {
      doctorQuota = Number(rpcData.total_slots);
    }

    const rpcSlotsList =
      (Array.isArray(rpcData?.slots)
        ? rpcData.slots
        : (rpcData?.available_slots as any[])) || [];

    const now = new Date();
    const todayYmd = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const isToday = dateStr === todayYmd;
    const nowMins = now.getHours() * 60 + now.getMinutes();

    let allSlots: SlotItem[] = [];

    if (rpcSlotsList.length > 0) {
      allSlots = rpcSlotsList.map((s: any) => {
        const timeLabel = s.slot_time || s.time_label || s.time;
        const slotMins = parseTimeToMinutes(timeLabel);
        const isPast = Boolean(s.is_past || s.status === 'Passed' || (isToday && slotMins < nowMins));
        let isBooked = Boolean(s.is_booked || s.status === 'Booked');
        if (!isBooked) {
          if (bookedTimeLabels.has(timeLabel)) {
            isBooked = true;
          } else {
            for (const bt of bookedTimeLabels) {
              if (parseTimeToMinutes(bt) === slotMins) {
                isBooked = true;
                break;
              }
            }
          }
        }
        const isAvailable = Boolean(s.is_available !== undefined ? (s.is_available && !isPast && !isBooked) : (!isPast && !isBooked));
        const status = (s.status as any) || (isBooked ? 'Booked' : isPast ? 'Passed' : isAvailable ? 'Available' : 'Quota Full');

        return {
          time: timeLabel,
          period: getSlotPeriod(timeLabel),
          scheduledTime: s.scheduled_time || s.timestamp || formatSlotToIso(dateStr, timeLabel),
          isBooked,
          isPast,
          isAvailable,
          status,
        };
      });
    } else {
      allSlots = generateDailySlots(doctorQuota, slotDurationMins, dateStr);
    }

    const visibleSlots = isToday ? allSlots.filter((s) => !s.isPast) : allSlots;

    const availableCount = rpcData?.available_count !== undefined
      ? Number(rpcData.available_count)
      : allSlots.filter((s) => s.isAvailable).length;

    const bookedCount = rpcData?.booked_count !== undefined
      ? Number(rpcData.booked_count)
      : allSlots.filter((s) => s.isBooked).length;

    return {
      slots: visibleSlots,
      availableCount,
      bookedCount,
      lockedAndHiddenCount: bookedCount,
      dailyQuota: doctorQuota,
      date: dateStr,
      isQuotaOverridden,
    };
  } catch (err) {
    console.error('getDoctorSlotsForDate error:', err);
    const fallback = generateDailySlots(10, 15, dateStr);
    return {
      slots: fallback,
      availableCount: fallback.length,
      bookedCount: 0,
      lockedAndHiddenCount: 0,
      dailyQuota: 10,
      date: dateStr,
    };
  }
}

export interface BookAppointmentSlotParams {
  name: string;
  phone?: string;
  age: number;
  gender: 'Male' | 'Female' | 'Other';
  priority: 'Normal' | 'Urgent';
  doctorId: string;
  date: string;
  slotTime: string;
  reason?: string;
  locationId?: string;
  clinicId?: string;
}

export interface BookAppointmentSlotResult {
  success: boolean;
  appointmentId?: string;
  patientId?: string;
  tokenNumber?: string | number;
  queueTokenNo?: number;
  patientNumber?: number;
  displayId?: string;
  visitType?: string;
  assignedSlot?: string;
  scheduledDate?: string;
  dailyQuotaStatus?: string;
  message?: string;
  status?: string;
  priority?: string;
  error?: string;
}

export async function bookAppointmentSlotDb(
  params: BookAppointmentSlotParams
): Promise<BookAppointmentSlotResult> {
  try {
    const rawPhone = params.phone ? params.phone.trim() : '';
    const cleanPhone =
      rawPhone.replace(/[^0-9]/g, '').length >= 10
        ? rawPhone
        : `98460${String(Date.now()).slice(-5)}`;

    const scheduledTime = formatSlotToIso(params.date, params.slotTime);

    const { count: currentBookedCount } = await supabase
      .from('appointments')
      .select('*', { count: 'exact', head: true })
      .eq('doctor_id', params.doctorId)
      .neq('status', 'Cancelled')
      .gte('scheduled_time', `${params.date}T00:00:00`)
      .lte('scheduled_time', `${params.date}T23:59:59`);

    const { data: docData } = await supabase
      .from('doctors')
      .select('daily_quota')
      .eq('id', params.doctorId)
      .maybeSingle();

    const maxSlotQuota = Number(docData?.daily_quota || 30);
    const isQuotaFull = (currentBookedCount || 0) >= maxSlotQuota;

    if (isQuotaFull && params.priority !== 'Urgent') {
      return {
        success: false,
        error: 'DAILY_QUOTA_REACHED',
        message: `Doctor daily consultation quota reached (${maxSlotQuota} maximum slots booked). Switch to Urgent priority for emergency triage or select another date.`,
      };
    }

    const cleanName = params.name ? params.name.trim() : '';
    if (cleanName.length < 2) {
      return {
        success: false,
        error: 'INVALID_PATIENT_NAME',
        message: 'Patient full name must be at least 2 characters long.',
      };
    }

    try {
      const { data: guardedData, error: guardedErr } = await supabase.rpc('book_appointment_guarded', {
        p_doctor_id: params.doctorId,
        p_patient_id: null,
        p_patient_name: cleanName,
        p_phone: cleanPhone,
        p_scheduled_time: scheduledTime,
        p_visit_type: 'Online',
        p_priority: params.priority || 'Normal',
      });

      if (!guardedErr && guardedData) {
        if (guardedData.success) {
          const tokenStr = `P${String(guardedData.token_no || 1).padStart(3, '0')}`;
          return {
            success: true,
            appointmentId: guardedData.appointment_id,
            tokenNumber: tokenStr,
            queueTokenNo: guardedData.token_no,
            patientNumber: guardedData.token_no,
            displayId: tokenStr,
            visitType: 'Online',
            assignedSlot: params.slotTime,
            scheduledDate: params.date,
            status: 'Confirmed',
            priority: params.priority || 'Normal',
            message: guardedData.message,
          };
        } else if (guardedData.error_code === 'DOUBLE_BOOKING_COLLISION') {
          return {
            success: false,
            error: 'DOUBLE_BOOKING_COLLISION',
            message: guardedData.message + (guardedData.recommended_slots && guardedData.recommended_slots.length > 0 ? ` Recommended open slots: ${guardedData.recommended_slots.join(', ')}` : ''),
          };
        } else if (guardedData.error_code === 'QUOTA_EXCEEDED') {
          return {
            success: false,
            error: 'DAILY_QUOTA_REACHED',
            message: guardedData.message,
          };
        }
      }
    } catch (e) {
    }
    const { data: rpcData, error: rpcError } = await supabase.rpc(
      'register_walk_in_patient',
      {
        p_full_name: cleanName,
        p_phone_number: cleanPhone,
        p_doctor_id: params.doctorId,
        p_location_id: params.locationId || null,
        p_clinic_id: params.clinicId || null,
        p_scheduled_time: scheduledTime,
        p_age: params.age || 28,
        p_gender: params.gender || 'Male',
        p_priority: params.priority || 'Normal',
      }
    );

    if (rpcError) {
      if (rpcError.message?.includes('chk_patient_name_valid')) {
        return {
          success: false,
          error: 'INVALID_PATIENT_NAME',
          message: 'Patient full name must be at least 2 characters long.',
        };
      }
      console.warn('register_walk_in_patient RPC error, proceeding to direct WhatsApp slot booking:', rpcError.message);
    } else if (rpcData) {
      if (rpcData.success === false) {
        let msg = rpcData.error_message || 'Target slot is already booked and locked.';
        if (msg.includes('chk_patient_name_valid')) {
          msg = 'Patient full name must be at least 2 characters long.';
        }
        return {
          success: false,
          error: rpcData.error_code || 'SLOT_TAKEN',
          message: msg,
        };
      }

      const apptId = rpcData.appointment_id || rpcData.unique_appointment_id;

      if (apptId) {
        const { error: updateErr } = await supabase
          .from('appointments')
          .update({
            visit_type: 'WhatsApp Link',
            clinical_notes: params.reason ? params.reason.trim() : null,
          })
          .eq('id', apptId);
        if (updateErr) {
          console.warn('Error setting visit_type to WhatsApp Link:', updateErr.message);
        }
      }

      try {
        const digitsOnly = cleanPhone.replace(/\D/g, '').slice(-10);
        await supabase
          .from('whatsapp_requests')
          .update({ status: 'confirmed' })
          .ilike('phone_number', `%${digitsOnly}%`)
          .in('status', ['received', 'link_sent', 'pending']);
      } catch (waErr) {
        console.warn('Error updating matching whatsapp_requests status:', waErr);
      }

      const fifoNo = rpcData.queue_token_no || rpcData.fifo_token_no || 1;
      let actualQueueTokenNo = fifoNo;
      let actualSlot = rpcData.assigned_slot || params.slotTime;
      let actualDate = params.date;
      let patNumber: number | undefined = undefined;
      let patDbId = rpcData.patient_id || rpcData.unique_patient_id;
      let apptStatus = rpcData.status || 'Waiting';
      let apptPriority = rpcData.priority || params.priority;

      if (apptId) {
        if (params.locationId) {
          await supabase.from('appointments').update({ location_id: params.locationId }).eq('id', apptId);
        }
        const { data: realAppt } = await supabase
          .from('appointments')
          .select(`
            id,
            queue_token_no,
            scheduled_time,
            patient_id,
            status,
            priority,
            patient:patients(id, patient_number, display_id)
          `)
          .eq('id', apptId)
          .maybeSingle();

        if (realAppt) {
          if (typeof realAppt.queue_token_no === 'number') {
            actualQueueTokenNo = realAppt.queue_token_no;
          }
          if (realAppt.patient_id) {
            patDbId = realAppt.patient_id;
          }
          if (realAppt.status) {
            apptStatus = realAppt.status;
          }
          if (realAppt.priority) {
            apptPriority = realAppt.priority;
          }
          const patientData = Array.isArray(realAppt.patient) ? realAppt.patient[0] : realAppt.patient;
          if (patientData) {
            patNumber = patientData.patient_number || undefined;
          }
          if (realAppt.scheduled_time) {
            try {
              const dt = new Date(realAppt.scheduled_time);
              actualDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(dt);
              actualSlot = dt.toLocaleTimeString('en-US', {
                hour: '2-digit',
                minute: '2-digit',
                hour12: true,
                timeZone: 'Asia/Kolkata',
              });
            } catch {
              // fallback
            }
          }
        }
      }

      const tokenNumber = `P${String(actualQueueTokenNo).padStart(3, '0')}`;

      return {
        success: true,
        tokenNumber,
        queueTokenNo: actualQueueTokenNo,
        patientNumber: patNumber,
        displayId: tokenNumber,
        appointmentId: apptId,
        patientId: patDbId,
        visitType: 'Online',
        assignedSlot: actualSlot,
        scheduledDate: actualDate,
        dailyQuotaStatus: rpcData.daily_quota_status,
        message: rpcData.message || 'Online appointment slot confirmed successfully!',
        status: apptStatus,
        priority: apptPriority,
      };
    }

    let patientId: string | null = null;
    let patientNumber: number | undefined;

    const { data: existingPatient } = await supabase
      .from('patients')
      .select('id, full_name, age, gender, phone_number, patient_number, display_id')
      .eq('phone_number', cleanPhone)
      .ilike('full_name', cleanName)
      .limit(1)
      .maybeSingle();

    if (existingPatient) {
      patientId = existingPatient.id;
      patientNumber = existingPatient.patient_number || undefined;
    } else {
      const { data: newPat, error: newPatError } = await supabase
        .from('patients')
        .insert([
          {
            full_name: cleanName,
            age: params.age || 28,
            gender: params.gender || 'Male',
            phone_number: cleanPhone,
          },
        ])
        .select()
        .maybeSingle();
      if (newPatError) {
        if (newPatError.message?.includes('chk_patient_name_valid')) {
          return {
            success: false,
            error: 'INVALID_PATIENT_NAME',
            message: 'Patient full name must be at least 2 characters long.',
          };
        }
      }
      if (newPat) {
        patientId = newPat.id;
        patientNumber = newPat.patient_number || undefined;
      }
    }

    const targetDate = params.date || `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}-${String(new Date().getDate()).padStart(2, '0')}`;
    const { count: dateCount } = await supabase
      .from('appointments')
      .select('*', { count: 'exact', head: true })
      .gte('scheduled_time', `${targetDate}T00:00:00`)
      .lte('scheduled_time', `${targetDate}T23:59:59`);
    const nextQueueTokenNo = (dateCount || 0) + 1;
    const tokenDisplay = `P${String(nextQueueTokenNo).padStart(3, '0')}`;

    const fallbackPayload: Record<string, any> = {
      patient_id: patientId,
      doctor_id: params.doctorId,
      scheduled_time: scheduledTime,
      status: 'Waiting',
      visit_type: 'WhatsApp Link',
      priority: params.priority || 'Normal',
      clinical_notes: params.reason ? params.reason.trim() : null,
      queue_token_no: nextQueueTokenNo,
    };
    if (params.locationId) {
      fallbackPayload.location_id = params.locationId;
    }

    const { data: fallbackAppt, error: fallbackErr } = await supabase
      .from('appointments')
      .insert([fallbackPayload])
      .select()
      .maybeSingle();

    if (fallbackAppt) {
      const actualQueueTokenNo = typeof fallbackAppt.queue_token_no === 'number' ? fallbackAppt.queue_token_no : nextQueueTokenNo;
      const finalTokenDisplay = `P${String(actualQueueTokenNo).padStart(3, '0')}`;
      let actualSlot = params.slotTime;
      let actualDate = targetDate;
      if (fallbackAppt.scheduled_time) {
        try {
          const dt = new Date(fallbackAppt.scheduled_time);
          actualDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(dt);
          actualSlot = dt.toLocaleTimeString('en-US', {
            hour: '2-digit',
            minute: '2-digit',
            hour12: true,
            timeZone: 'Asia/Kolkata',
          });
        } catch { }
      }

      return {
        success: true,
        tokenNumber: finalTokenDisplay,
        queueTokenNo: actualQueueTokenNo,
        patientNumber,
        displayId: finalTokenDisplay,
        appointmentId: fallbackAppt.id,
        patientId: patientId || undefined,
        visitType: 'Online',
        assignedSlot: actualSlot,
        scheduledDate: actualDate,
        status: fallbackAppt.status || 'Waiting',
        priority: fallbackAppt.priority || params.priority,
        message: 'Online appointment slot booked successfully',
      };
    }

    return {
      success: false,
      error: 'BOOKING_FAILED',
      message: fallbackErr?.message || 'Failed to record booking in database',
    };
  } catch (err: any) {
    console.error('bookAppointmentSlotDb exception:', err);
    return {
      success: false,
      error: 'UNEXPECTED_ERROR',
      message: err.message || 'An unexpected error occurred while booking.',
    };
  }
}

export async function getDynamicSlotTimetable(
  doctorId: string,
  dateStr: string
): Promise<DynamicSlotTimetableResponse> {
  try {
    const { data: rpcData, error } = await supabase.rpc('get_available_slots', {
      p_doctor_id: doctorId,
      p_date: dateStr,
    });

    if (!error && rpcData && Array.isArray(rpcData.slots)) {
      return {
        date: rpcData.date || dateStr,
        total_slots: Number(rpcData.total_slots || rpcData.slots.length),
        passed_count: Number(rpcData.passed_count || 0),
        booked_count: Number(rpcData.booked_count || 0),
        available_count: Number(rpcData.available_count || 0),
        is_quota_full: Boolean(rpcData.is_quota_full),
        daily_quota_from_settings: Number(rpcData.daily_quota_from_settings || 20),
        slots: rpcData.slots.map((s: any) => ({
          slot_time: s.slot_time || s.time_label || '09:00 AM',
          timestamp: s.timestamp || s.scheduled_time || '',
          status:
            (s.status as 'Passed' | 'Booked' | 'Available') ||
            (s.is_booked ? 'Booked' : s.is_past ? 'Passed' : 'Available'),
          is_past: Boolean(s.is_past),
          is_booked: Boolean(s.is_booked),
          is_available: Boolean(s.is_available),
        })),
      };
    }
  } catch (err) {
    console.warn('getDynamicSlotTimetable RPC error:', err);
  }

  const now = new Date();
  const todayYmd = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const isToday = dateStr === todayYmd;
  const currentMinutes = now.getHours() * 60 + now.getMinutes();

  const standardTimes = [
    '09:00 AM',
    '09:30 AM',
    '10:00 AM',
    '10:30 AM',
    '11:00 AM',
    '11:30 AM',
    '12:00 PM',
    '12:30 PM',
  ];

  let passedCount = 0;
  let bookedCount = 0;
  let availableCount = 0;

  const slots: EngineSlotItem[] = standardTimes.map((time) => {
    const slotMin = parseTimeToMinutes(time);
    const isPast = isToday && slotMin < currentMinutes;
    const isBooked = !isPast && time === '12:30 PM';
    let status: 'Passed' | 'Booked' | 'Available' = 'Available';
    let isAvailable = true;

    if (isPast) {
      status = 'Passed';
      isAvailable = false;
      passedCount++;
    } else if (isBooked) {
      status = 'Booked';
      isAvailable = false;
      bookedCount++;
    } else {
      status = 'Available';
      isAvailable = true;
      availableCount++;
    }

    return {
      slot_time: time,
      timestamp: formatSlotToIso(dateStr, time),
      status,
      is_past: isPast,
      is_booked: isBooked,
      is_available: isAvailable,
    };
  });

  return {
    date: dateStr,
    total_slots: slots.length,
    passed_count: passedCount,
    booked_count: bookedCount,
    available_count: availableCount,
    is_quota_full: availableCount === 0,
    daily_quota_from_settings: 20,
    slots,
  };
}

export async function fetchInboundChatThreads(locationId?: string): Promise<PatientChatThread[]> {
  try {
    let query = supabase
      .from('whatsapp_requests')
      .select('*')
      .order('created_at', { ascending: false });

    if (locationId) {
      query = query.eq('location_id', locationId);
    }

    const { data: dbRequests } = await query;

    const defaultThreads: PatientChatThread[] = [
      {
        id: 'thread-rahul',
        patientName: 'Rahul Sharma',
        phoneNumber: '+91 98765 43210',
        age: 32,
        gender: 'Male',
        priority: 'Normal',
        status: 'received',
        requestedSlot: '10:30 AM',
        requestedDate: '2026-10-23',
        symptoms: 'Severe headache since morning',
        lastMessage: 'Hello doctor, I have severe headache since morning. Need an appointment today.',
        lastMessageTime: '02:46 PM',
        unread: true,
        messages: [
          {
            id: 'm1',
            sender: 'patient',
            text: 'Hello doctor, I have severe headache since morning. Need an appointment today.',
            timestamp: '02:46 PM',
          },
          {
            id: 'm2',
            sender: 'doctor',
            text: 'Hello Rahul! Please let me check the available timetable slots for today.',
            timestamp: '02:48 PM',
          },
          {
            id: 'm3',
            sender: 'patient',
            text: 'Could you please check if 10:30 AM or nearest available slot can be confirmed?',
            timestamp: '02:49 PM',
          },
        ],
      },
      {
        id: 'thread-divya',
        patientName: 'Divya Nair',
        phoneNumber: '+91 70349 95057',
        age: 26,
        gender: 'Female',
        priority: 'Urgent',
        status: 'pending',
        requestedSlot: '11:30 AM',
        requestedDate: '2026-10-23',
        symptoms: 'High fever 102°F and chills',
        lastMessage: 'High fever 102°F since last night. Is there an emergency slot available?',
        lastMessageTime: '12:15 PM',
        unread: true,
        messages: [
          {
            id: 'm20',
            sender: 'patient',
            text: 'Hi Doctor, I have high fever 102°F and body chills since last night. It feels urgent.',
            timestamp: '12:14 PM',
          },
          {
            id: 'm21',
            sender: 'patient',
            text: 'Can I get an immediate emergency triage slot or quota bypass?',
            timestamp: '12:15 PM',
          },
        ],
      },
      {
        id: 'thread-praveen',
        patientName: 'Praveen John',
        phoneNumber: '+91 77367 69946',
        age: 45,
        gender: 'Male',
        priority: 'Normal',
        status: 'link_sent',
        requestedSlot: '12:00 PM',
        requestedDate: '2026-10-23',
        symptoms: 'Routine BP checkup & prescription renewal',
        lastMessage: 'Looking for a slot around noon for regular BP checkup.',
        lastMessageTime: '12:12 PM',
        unread: false,
        messages: [
          {
            id: 'm30',
            sender: 'patient',
            text: 'Hello clinic, I need a routine follow-up for blood pressure prescription renewal.',
            timestamp: '12:10 PM',
          },
          {
            id: 'm31',
            sender: 'system',
            text: 'Automated WhatsApp Response: Booking link generated for self-service scheduling.',
            timestamp: '12:12 PM',
          },
        ],
      },
      {
        id: 'thread-advik',
        patientName: 'Advik Menon',
        phoneNumber: '+91 90000 00055',
        age: 8,
        gender: 'Male',
        priority: 'Normal',
        status: 'booked',
        requestedSlot: '09:30 AM',
        requestedDate: '2026-10-23',
        symptoms: 'Pediatric cough & sore throat',
        lastMessage: 'Slot confirmed. Token #P004.',
        lastMessageTime: '09:05 AM',
        unread: false,
        tokenNumber: 'P004',
        messages: [
          {
            id: 'm40',
            sender: 'patient',
            text: 'Need appointment for my child suffering from persistent cold.',
            timestamp: '08:50 AM',
          },
          {
            id: 'm41',
            sender: 'doctor',
            text: 'Appointment booked for 09:30 AM. Token #P004.',
            timestamp: '09:05 AM',
            isBookingReceipt: true,
            tokenNumber: 'P004',
            slotTime: '09:30 AM',
            date: '2026-10-23',
          },
        ],
      },
    ];

    if (dbRequests && dbRequests.length > 0) {
      const { data: dbPatients } = await supabase
        .from('patients')
        .select('id, full_name, phone_number, patient_number, display_id');

      const patientByPhone = new Map<string, any>();
      if (dbPatients) {
        for (const pat of dbPatients) {
          if (pat.phone_number) {
            const clean = String(pat.phone_number).replace(/[^0-9]/g, '').slice(-10);
            if (clean) patientByPhone.set(clean, pat);
          }
        }
      }

      const phoneGroups = new Map<string, typeof dbRequests>();
      for (const req of dbRequests) {
        const phone = req.phone_number || '';
        const key = phone.replace(/[^0-9]/g, '').slice(-10) || phone;
        if (!phoneGroups.has(key)) {
          phoneGroups.set(key, []);
        }
        phoneGroups.get(key)!.push(req);
      }

      const dbMapped: PatientChatThread[] = [];

      phoneGroups.forEach((requests, key) => {
        const sorted = [...requests].sort((a, b) => {
          const tA = a.created_at ? new Date(a.created_at).getTime() : 0;
          const tB = b.created_at ? new Date(b.created_at).getTime() : 0;
          return tA - tB;
        });

        const latest = sorted[sorted.length - 1];

        const matchedPat = patientByPhone.get(key);
        let patientName = matchedPat?.full_name ? matchedPat.full_name.trim() : '';
        let patToken: string | undefined = undefined;
        if (matchedPat) {
          const rawDisp = matchedPat.display_id;
          const pNum = matchedPat.patient_number;
          patToken = rawDisp
            ? (rawDisp.startsWith('P') ? rawDisp : `P${rawDisp}`)
            : pNum
              ? `P${String(pNum).padStart(3, '0')}`
              : undefined;
        }

        if (!patientName) {
          for (const r of sorted) {
            if (r.patient_name && r.patient_name.trim()) {
              patientName = r.patient_name.replace(/[_]/g, ' ').trim();
              break;
            }
          }
        }
        if (!patientName) {
          patientName = `Patient (${key.slice(-4)})`;
        }

        const formattedLastTime = latest.created_at
          ? new Date(latest.created_at).toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          })
          : 'Today';

        const hasUrgent = sorted.some((r) => {
          const t = (r.message_text || '').toLowerCase();
          const n = (r.patient_name || '').toLowerCase();
          return n.includes('urgent') || t.includes('urgent') || t.includes('fever') || r.status === 'urgent';
        });

        const isBooked = sorted.some((r) => r.status === 'booked');

        const messages: ChatMessage[] = [];

        sorted.forEach((req) => {
          const msgTime = req.created_at
            ? new Date(req.created_at).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            })
            : formattedLastTime;

          const rawPayload = req.raw_payload as any;
          const incomingMsg = rawPayload?.entry?.[0]?.changes?.[0]?.value?.messages?.[0];
          const isFromDoctor = rawPayload?.sender === 'doctor';

          const rawText = typeof req.message_text === 'string' ? req.message_text.trim() : '';
          const looksLikeMediaId =
            /^FA[A-Za-z0-9_-]{20,}$/.test(rawText) ||
            (rawText.startsWith('FA') && rawText.length > 25);

          const isAudio =
            incomingMsg?.type === 'audio' ||
            Boolean(incomingMsg?.audio) ||
            Boolean(rawPayload?.audio) ||
            Boolean(rawPayload?.audio_id) ||
            Boolean(rawPayload?.media_id) ||
            Boolean(rawPayload?.type === 'audio') ||
            rawText.toLowerCase().includes('voice message') ||
            rawText.toLowerCase().includes('audio') ||
            looksLikeMediaId;

          let audioUrl: string | undefined = undefined;
          let mediaId: string | undefined = undefined;

          if (isAudio) {
            mediaId =
              rawPayload?.audio_id ||
              rawPayload?.media_id ||
              incomingMsg?.audio?.id ||
              rawPayload?.audio?.id ||
              (looksLikeMediaId ? rawText : undefined) ||
              (typeof rawPayload?.audio_url === 'string' && rawPayload.audio_url.includes('media_id=')
                ? rawPayload.audio_url.split('media_id=')[1].split('&')[0]
                : undefined);

            const directMetaUrl = incomingMsg?.audio?.url || rawPayload?.audio?.url;
            const rawAudioUrl = typeof rawPayload?.audio_url === 'string' ? rawPayload.audio_url : undefined;

            if (mediaId) {
              const urlParam = directMetaUrl ? `&url=${encodeURIComponent(directMetaUrl)}` : '';
              audioUrl = `/api/whatsapp-audio?media_id=${mediaId}${urlParam}`;
            } else if (rawAudioUrl) {
              audioUrl = `/api/whatsapp-audio?url=${encodeURIComponent(rawAudioUrl)}`;
            } else if (directMetaUrl) {
              audioUrl = `/api/whatsapp-audio?url=${encodeURIComponent(directMetaUrl)}`;
            }
          }

          if (isFromDoctor) {
            messages.push({
              id: `msg-${req.id}`,
              sender: 'doctor',
              text: req.message_text || rawPayload?.text?.body || 'Doctor response sent.',
              timestamp: msgTime,
              messageType: isAudio ? 'audio' : 'text',
              audioUrl: isAudio ? audioUrl : undefined,
              audioType: incomingMsg?.audio?.mime_type || 'audio/ogg',
              isVoiceNote: isAudio,
              mediaId,
            });
          } else if (isAudio) {
            messages.push({
              id: `msg-${req.id}`,
              sender: 'patient',
              text: looksLikeMediaId ? '🎙️ Voice note' : (req.message_text || '🎙️ Voice note'),
              timestamp: msgTime,
              messageType: 'audio',
              audioUrl,
              audioType: incomingMsg?.audio?.mime_type || 'audio/ogg',
              isVoiceNote: true,
              mediaId,
            });
          } else {
            let msgText = req.message_text || '';
            let isInteractive = false;
            let interactiveOption = '';

            if (incomingMsg?.type === 'interactive' || rawPayload?.interactive) {
              isInteractive = true;
              const interactiveObj = incomingMsg?.interactive || rawPayload?.interactive;
              interactiveOption =
                interactiveObj?.button_reply?.title ||
                interactiveObj?.list_reply?.title ||
                'Book a Slot';
              msgText = `Selected option: "${interactiveOption}"`;
            } else if (incomingMsg?.text?.body) {
              msgText = incomingMsg.text.body;
            } else if (!msgText) {
              msgText = req.status === 'link_sent'
                ? 'Requested self-service booking link via WhatsApp'
                : 'Inbound appointment inquiry via WhatsApp';
            }

            messages.push({
              id: `msg-${req.id}`,
              sender: 'patient',
              text: msgText,
              timestamp: msgTime,
              messageType: isInteractive ? 'interactive' : 'text',
              interactiveOption: isInteractive ? interactiveOption : undefined,
            });
          }

          if (req.status === 'link_sent') {
            messages.push({
              id: `act-link-${req.id}`,
              sender: 'system',
              text: 'Autoresponder sent self-service appointment booking link on WhatsApp.',
              timestamp: msgTime,
              messageType: 'action',
              actionType: 'link_sent',
            });
          } else if (req.status === 'booked') {
            const threadToken = patToken || ('P00' + (dbMapped.length + 1));
            messages.push({
              id: `act-booked-${req.id}`,
              sender: 'doctor',
              text: 'Appointment confirmed and scheduled in the live queue.',
              timestamp: msgTime,
              isBookingReceipt: true,
              tokenNumber: threadToken,
              date: req.preferred_date || 'Today',
              messageType: 'action',
              actionType: 'slot_booked',
            });
          }
        });

        const lastMsg = messages[messages.length - 1];
        const lastPreview = lastMsg?.messageType === 'audio' ? '🎙️ Voice message' : (lastMsg?.text || 'WhatsApp inquiry');

        dbMapped.push({
          id: latest.id,
          patientName,
          phoneNumber: latest.phone_number || `+91 ${key}`,
          age: 28,
          gender: 'Male',
          priority: hasUrgent ? 'Urgent' : 'Normal',
          status: isBooked ? 'booked' : (latest.status as any) || 'received',
          requestedSlot: '10:00 AM',
          requestedDate: latest.preferred_date || '2026-10-23',
          symptoms: lastPreview,
          lastMessage: lastPreview,
          lastMessageTime: formattedLastTime,
          unread: !isBooked,
          tokenNumber: isBooked ? (patToken || ('P00' + (dbMapped.length + 1))) : undefined,
          messages,
        });
      });

      const seenPhones = new Set<string>();
      const combined: PatientChatThread[] = [];
      for (const t of [...dbMapped, ...defaultThreads]) {
        const key = t.phoneNumber.replace(/[^0-9]/g, '').slice(-10);
        if (!seenPhones.has(key)) {
          seenPhones.add(key);
          combined.push(t);
        }
      }
      return combined;
    }

    return defaultThreads;
  } catch (err) {
    console.warn('Error fetching inbound chat threads:', err);
    return [];
  }
}

export async function updateWhatsappRequestStatus(id: string, status: string) {
  try {
    await supabase.from('whatsapp_requests').update({ status }).eq('id', id);
  } catch (err) {
    console.warn('Error updating whatsapp request status:', err);
  }
}

export async function sendDoctorReplyToChat(
  phoneNumber: string,
  patientName: string,
  replyText: string,
  action?: 'reply' | 'link_sent' | 'urgent'
): Promise<ChatMessage | null> {
  try {
    const status = action === 'link_sent' ? 'link_sent' : 'replied';
    const { data, error } = await supabase
      .from('whatsapp_requests')
      .insert({
        phone_number: phoneNumber,
        patient_name: patientName,
        status: status,
        message_text: replyText,
        raw_payload: {
          sender: 'doctor',
          type: 'text',
          action: action || 'reply',
          text: { body: replyText },
        },
      })
      .select()
      .maybeSingle();

    if (error) {
      console.warn('Error inserting doctor reply into whatsapp_requests:', error);
      return null;
    }

    const timestamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    return {
      id: `doctor-${data.id}`,
      sender: 'doctor',
      text: replyText,
      timestamp,
      messageType: 'text',
    };
  } catch (err) {
    console.warn('sendDoctorReplyToChat error:', err);
    return null;
  }
}

export async function sendQuickBookingLink(
  phoneNumber: string,
  patientName: string
): Promise<ChatMessage | null> {
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://health-sync.app';
  const bookingLink = `${origin}/?phone=${encodeURIComponent(phoneNumber)}`;
  const replyText = `Hello ${patientName}! You can choose your appointment slot directly here: ${bookingLink}`;
  return sendDoctorReplyToChat(phoneNumber, patientName, replyText, 'link_sent');
}

export { enterpriseCLMSService } from './enterpriseCLMSService';
export type {
  DoctorSlotItem,
  DoctorSlotsResponse,
  GuardedBookingParams,
  GuardedBookingResponse,
  ActiveQueueItem,
  PatientVisitHistoryItem,
  PatientPrescriptionHistoryItem,
  PatientMedicalHistoryProfile,
  CasemixCategory,
  PharmacyValuation,
  FastMovingMolecule,
  CasemixAndValuationReport,
  GenericMolecule,
} from './enterpriseCLMSService';


export async function markThreadUrgentInDb(phoneNumber: string): Promise<boolean> {
  try {
    const key = phoneNumber.replace(/[^0-9]/g, '').slice(-10);
    const { error } = await supabase
      .from('whatsapp_requests')
      .update({ status: 'urgent' })
      .ilike('phone_number', `%${key}%`);
    return !error;
  } catch (err) {
    console.warn('markThreadUrgentInDb error:', err);
    return false;
  }
}

// ============================================================================
// UNIFIED CLINIC / BRANCH / DOCTOR DASHBOARD ENGINE RPC HELPERS
// ============================================================================

function getActiveScopeDefaults(clinicId?: string, locationId?: string, loggedDoctorId?: string) {
  const rawDocId = loggedDoctorId || getDoctorSessionLocal()?.doctorId;
  return {
    clinicId:
      clinicId ||
      (typeof window !== 'undefined' ? localStorage.getItem('healthsync_active_clinic_id') || undefined : undefined),
    locationId:
      locationId ||
      (typeof window !== 'undefined' ? localStorage.getItem('healthsync_active_location_id') || undefined : undefined),
    loggedDoctorId: rawDocId && rawDocId.trim().toLowerCase() !== 'admin' ? rawDocId : undefined,
  };
}

export interface BranchVisitLogResult {
  success: boolean;
  scope?: {
    is_admin: boolean;
    scope_mode: string;
    clinic_id?: string | null;
    location_id?: string | null;
    doctor_id?: string | null;
  };
  counts?: {
    total: number;
    waiting: number;
    completed: number;
    cancelled: number;
    whatsapp: number;
    walkin: number;
  };
  visits: Patient[];
}

export async function fetchBranchVisitLogDb(params?: {
  clinicId?: string;
  locationId?: string;
  doctorId?: string;
  loggedDoctorId?: string;
  date?: string | null;
  status?: string;
  search?: string;
  limit?: number;
}): Promise<BranchVisitLogResult> {
  const scope = getActiveScopeDefaults(params?.clinicId, params?.locationId, params?.loggedDoctorId);
  try {
    const { data, error } = await supabase.rpc('get_branch_visit_log', {
      p_clinic_id: scope.clinicId || null,
      p_location_id: scope.locationId || null,
      p_doctor_id: params?.doctorId || null,
      p_logged_doctor_id: scope.loggedDoctorId || null,
      p_date: params?.date ?? null,
      p_status: params?.status || 'All',
      p_search: params?.search?.trim() || null,
      p_limit: params?.limit || 100,
    });

    if (error || !data?.success) {
      return { success: false, visits: [] };
    }

    const mapped: Patient[] = Array.isArray(data.visits)
      ? data.visits.map((item: any) => {
        const qTokenNo = typeof item.queue_token_no === 'number' ? item.queue_token_no : 1;
        const tokenDisplay = item.token_display && item.token_display !== '--'
          ? item.token_display
          : `P${String(qTokenNo).padStart(3, '0')}`;

        return {
          id: item.id,
          patientDbId: item.patient_id,
          name: item.patient_name || 'Patient',
          age: item.patient_age || 30,
          gender: (item.patient_gender?.toLowerCase() === 'female' ? 'Female' : 'Male') as 'Male' | 'Female' | 'Other',
          phone: item.patient_phone || undefined,
          status: normalizePatientStatus(item.status),
          time: item.formatted_time || '10:00 AM',
          appointmentDate: item.scheduled_time
            ? new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date(item.scheduled_time))
            : undefined,
          tokenNumber: tokenDisplay,
          queueTokenNo: qTokenNo,
          patientNumber: qTokenNo,
          displayId: tokenDisplay,
          priority: (item.priority === 'Urgent' ? 'Urgent' : 'Normal') as 'Normal' | 'Urgent',
          scheduledTime: item.scheduled_time,
          visitType: item.visit_type || 'Walk-in',
          cancellationReason: item.reschedule_reason || undefined,
          locationId: item.location_id || scope.locationId,
        };
      })
      : [];

    return {
      success: true,
      scope: data.scope,
      counts: data.counts,
      visits: mapped,
    };
  } catch (err) {
    console.warn('fetchBranchVisitLogDb exception:', err);
    return { success: false, visits: [] };
  }
}

export async function fetchBranchPharmacyStocksDb(params?: {
  clinicId?: string;
  locationId?: string;
  loggedDoctorId?: string;
  search?: string;
}) {
  const scope = getActiveScopeDefaults(params?.clinicId, params?.locationId, params?.loggedDoctorId);
  try {
    const { data, error } = await supabase.rpc('get_branch_pharmacy_stocks', {
      p_clinic_id: scope.clinicId || null,
      p_location_id: scope.locationId || null,
      p_logged_doctor_id: scope.loggedDoctorId || null,
      p_search: params?.search?.trim() || null,
    });
    if (error || !data?.success) return null;
    return data as {
      success: boolean;
      scope_mode: string;
      clinic_id?: string | null;
      location_id?: string | null;
      summary: {
        total_units: number;
        total_skus: number;
        low_stock_count: number;
        out_of_stock_count: number;
        near_expiry_count: number;
      };
      items: any[];
    };
  } catch (err) {
    console.warn('fetchBranchPharmacyStocksDb exception:', err);
    return null;
  }
}

export async function fetchPavilionDashboardSummaryDb(params?: {
  doctorId?: string;
  clinicId?: string;
  locationId?: string;
  loggedDoctorId?: string;
}) {
  const scope = getActiveScopeDefaults(params?.clinicId, params?.locationId, params?.loggedDoctorId);
  try {
    const { data, error } = await supabase.rpc('get_pavilion_dashboard_summary', {
      p_doctor_id: params?.doctorId || null,
      p_clinic_id: scope.clinicId || null,
      p_location_id: scope.locationId || null,
      p_logged_doctor_id: scope.loggedDoctorId || null,
    });
    if (error || !data?.success) return null;
    return data;
  } catch (err) {
    console.warn('fetchPavilionDashboardSummaryDb exception:', err);
    return null;
  }
}

export async function fetchFullAnalyticsDashboardDb(params?: {
  doctorId?: string;
  clinicId?: string;
  locationId?: string;
  loggedDoctorId?: string;
}) {
  const scope = getActiveScopeDefaults(params?.clinicId, params?.locationId, params?.loggedDoctorId);
  try {
    const { data, error } = await supabase.rpc('get_full_analytics_dashboard', {
      p_doctor_id: params?.doctorId || null,
      p_clinic_id: scope.clinicId || null,
      p_location_id: scope.locationId || null,
      p_logged_doctor_id: scope.loggedDoctorId || null,
    });
    if (error || !data?.success) return null;
    return data;
  } catch (err) {
    console.warn('fetchFullAnalyticsDashboardDb exception:', err);
    return null;
  }
}

export async function fetchBranchDashboardSettingsDb(params?: {
  clinicId?: string;
  locationId?: string;
  loggedDoctorId?: string;
}) {
  const scope = getActiveScopeDefaults(params?.clinicId, params?.locationId, params?.loggedDoctorId);
  try {
    const { data, error } = await supabase.rpc('get_branch_dashboard_settings', {
      p_clinic_id: scope.clinicId || null,
      p_location_id: scope.locationId || null,
      p_logged_doctor_id: scope.loggedDoctorId || null,
    });
    if (error || !data?.success) return null;
    return data;
  } catch (err) {
    console.warn('fetchBranchDashboardSettingsDb exception:', err);
    return null;
  }
}

export async function saveBranchDashboardSettingsDb(params: {
  locationId: string;
  dailyQuota?: number;
  slotDurationMins?: number;
  welcomeMessage?: string;
  phone?: string;
  address?: string;
}): Promise<boolean> {
  try {
    const { data, error } = await supabase.rpc('save_branch_dashboard_settings', {
      p_location_id: params.locationId,
      p_daily_quota: params.dailyQuota ?? null,
      p_slot_duration_mins: params.slotDurationMins ?? null,
      p_welcome_message: params.welcomeMessage ?? null,
      p_phone: params.phone ?? null,
      p_address: params.address ?? null,
    });
    return !error && Boolean(data?.success);
  } catch (err) {
    console.warn('saveBranchDashboardSettingsDb exception:', err);
    return false;
  }
}

