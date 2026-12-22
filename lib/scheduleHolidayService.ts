import { supabase } from './supabaseClient';
import { getTodayIST } from './utils';
import { DbDoctor } from '@/types/database';

export interface DoctorShift {
  id: string;
  name: string;
  startTime: string;
  endTime: string;
  slotDurationMins: number;
  bufferMins: number;
}

export interface DaySchedule {
  dayOfWeek: number;
  dayName: string;
  isEnabled: boolean;
  shifts: DoctorShift[];
}

export interface ClinicHoliday {
  id: string;
  date: string;
  name: string;
  description?: string;
  type: 'full-day' | 'partial-day';
  startTime?: string;
  endTime?: string;
  createdAt?: string;
}

export interface QuotaOverride {
  id: string;
  doctorId: string;
  doctorName: string;
  date: string;
  customQuota: number;
  reason?: string;
  createdAt?: string;
}

const STORAGE_SHIFTS = 'healthsync_weekly_shifts';
const STORAGE_HOLIDAYS = 'healthsync_clinic_holidays';
const STORAGE_OVERRIDES = 'healthsync_quota_overrides';

function resolveLocationId(locationId?: string): string | undefined {
  if (locationId) return locationId;
  if (typeof window !== 'undefined') {
    return localStorage.getItem('healthsync_active_location_id') || undefined;
  }
  return undefined;
}

function getScopedKeys(baseStorage: string, baseConfig: string, locationId?: string) {
  const effectiveLocationId = resolveLocationId(locationId);
  return {
    effectiveLocationId,
    storageKey: effectiveLocationId ? `${baseStorage}_${effectiveLocationId}` : baseStorage,
    configKey: effectiveLocationId ? `${baseConfig}_${effectiveLocationId}` : baseConfig,
  };
}

async function getBranchDoctorIds(effectiveLocationId?: string, clinicId?: string): Promise<string[]> {
  const activeClinicId =
    clinicId || (typeof window !== 'undefined' ? localStorage.getItem('healthsync_active_clinic_id') || undefined : undefined);

  let docQuery = supabase.from('doctors').select('id').neq('is_deleted', true);
  if (activeClinicId) docQuery = docQuery.eq('clinic_id', activeClinicId);
  if (effectiveLocationId) {
    docQuery = docQuery.eq('location_id', effectiveLocationId);
  }
  const { data: branchDocs } = await docQuery;
  if (branchDocs && branchDocs.length > 0) {
    return branchDocs.map((d) => d.id);
  }

  // Fallback for clinics whose doctors are shared (location_id IS NULL)
  if (effectiveLocationId) {
    let sharedQuery = supabase.from('doctors').select('id').neq('is_deleted', true).is('location_id', null);
    if (activeClinicId) sharedQuery = sharedQuery.eq('clinic_id', activeClinicId);
    const { data: sharedDocs } = await sharedQuery;
    if (sharedDocs && sharedDocs.length > 0) {
      return sharedDocs.map((d) => d.id);
    }
  }

  return [];
}

export const SLOT_DURATIONS = [5, 10, 15, 20, 30, 45, 60];
export const BUFFER_TIMES = [0, 5, 10, 15];

export const DEFAULT_WEEKLY_SCHEDULE: DaySchedule[] = [
  {
    dayOfWeek: 1,
    dayName: 'Monday',
    isEnabled: true,
    shifts: [
      { id: 'mon-1', name: 'Morning OPD', startTime: '09:00', endTime: '13:00', slotDurationMins: 15, bufferMins: 5 },
      { id: 'mon-2', name: 'Afternoon OPD', startTime: '14:00', endTime: '16:30', slotDurationMins: 15, bufferMins: 5 },
      { id: 'mon-3', name: 'Evening Clinic', startTime: '16:30', endTime: '20:00', slotDurationMins: 15, bufferMins: 5 },
    ],
  },
  {
    dayOfWeek: 2,
    dayName: 'Tuesday',
    isEnabled: true,
    shifts: [
      { id: 'tue-1', name: 'Morning OPD', startTime: '09:00', endTime: '13:00', slotDurationMins: 15, bufferMins: 5 },
      { id: 'tue-2', name: 'Afternoon OPD', startTime: '14:00', endTime: '16:30', slotDurationMins: 15, bufferMins: 5 },
      { id: 'tue-3', name: 'Evening Clinic', startTime: '16:30', endTime: '20:00', slotDurationMins: 15, bufferMins: 5 },
    ],
  },
  {
    dayOfWeek: 3,
    dayName: 'Wednesday',
    isEnabled: true,
    shifts: [
      { id: 'wed-1', name: 'Morning OPD', startTime: '09:00', endTime: '13:00', slotDurationMins: 15, bufferMins: 5 },
      { id: 'wed-2', name: 'Afternoon OPD', startTime: '14:00', endTime: '16:30', slotDurationMins: 15, bufferMins: 5 },
      { id: 'wed-3', name: 'Evening Clinic', startTime: '16:30', endTime: '20:00', slotDurationMins: 15, bufferMins: 5 },
    ],
  },
  {
    dayOfWeek: 4,
    dayName: 'Thursday',
    isEnabled: true,
    shifts: [
      { id: 'thu-1', name: 'Morning OPD', startTime: '09:00', endTime: '13:00', slotDurationMins: 15, bufferMins: 5 },
      { id: 'thu-2', name: 'Afternoon OPD', startTime: '14:00', endTime: '16:30', slotDurationMins: 15, bufferMins: 5 },
      { id: 'thu-3', name: 'Evening Clinic', startTime: '16:30', endTime: '20:00', slotDurationMins: 15, bufferMins: 5 },
    ],
  },
  {
    dayOfWeek: 5,
    dayName: 'Friday',
    isEnabled: true,
    shifts: [
      { id: 'fri-1', name: 'Morning OPD', startTime: '09:00', endTime: '13:00', slotDurationMins: 15, bufferMins: 5 },
      { id: 'fri-2', name: 'Afternoon OPD', startTime: '14:00', endTime: '16:30', slotDurationMins: 15, bufferMins: 5 },
      { id: 'fri-3', name: 'Evening Clinic', startTime: '16:30', endTime: '20:00', slotDurationMins: 15, bufferMins: 5 },
    ],
  },
  {
    dayOfWeek: 6,
    dayName: 'Saturday',
    isEnabled: true,
    shifts: [
      { id: 'sat-1', name: 'Morning Session', startTime: '09:00', endTime: '14:00', slotDurationMins: 15, bufferMins: 5 },
    ],
  },
  {
    dayOfWeek: 7,
    dayName: 'Sunday',
    isEnabled: false,
    shifts: [
      { id: 'sun-1', name: 'Emergency Triage', startTime: '10:00', endTime: '13:00', slotDurationMins: 20, bufferMins: 5 },
    ],
  },
];

export const DEFAULT_HOLIDAYS: ClinicHoliday[] = [
  {
    id: 'hol-1',
    date: '2026-11-26',
    name: 'Thanksgiving & Annual Health Audit',
    description: 'Chamber closed for digital inventory audit & sanitization.',
    type: 'full-day',
    createdAt: new Date().toISOString(),
  },
  {
    id: 'hol-2',
    date: '2026-12-25',
    name: 'Christmas Day',
    description: 'Official clinical public holiday.',
    type: 'full-day',
    createdAt: new Date().toISOString(),
  },
  {
    id: 'hol-3',
    date: '2026-12-31',
    name: 'New Year’s Eve',
    description: 'Half-day clinic; evening emergency buffer active.',
    type: 'partial-day',
    startTime: '14:00',
    endTime: '20:00',
    createdAt: new Date().toISOString(),
  },
];

export const DEFAULT_OVERRIDES: QuotaOverride[] = [
  {
    id: 'ovr-1',
    doctorId: 'doc-sunny-default',
    doctorName: 'Dr. Sunny',
    date: '2026-11-14',
    customQuota: 50,
    reason: 'World Diabetes Day Community Screening Camp',
    createdAt: new Date().toISOString(),
  },
];

export function timeToMinutes(t: string): number {
  if (!t) return 0;
  const [h, m] = t.split(':').map((v) => parseInt(v, 10) || 0);
  return h * 60 + m;
}

export function calculateShiftSlots(shift: DoctorShift): number {
  const start = timeToMinutes(shift.startTime);
  const end = timeToMinutes(shift.endTime);
  if (end <= start) return 0;
  const cycle = (shift.slotDurationMins || 15) + (shift.bufferMins || 0);
  if (cycle <= 0) return 0;
  return Math.floor((end - start) / cycle);
}

export function checkShiftOverlap(
  shift: { startTime: string; endTime: string },
  otherShifts: { startTime: string; endTime: string }[],
  excludeId?: string
): boolean {
  const s1 = timeToMinutes(shift.startTime);
  const e1 = timeToMinutes(shift.endTime);
  if (e1 <= s1) return true;

  for (const other of otherShifts) {
    if ((other as any).id === excludeId) continue;
    const s2 = timeToMinutes(other.startTime);
    const e2 = timeToMinutes(other.endTime);
    if (s1 < e2 && e1 > s2) {
      return true;
    }
  }
  return false;
}


export async function fetchWeeklyShifts(locationId?: string): Promise<DaySchedule[]> {
  const { storageKey, configKey } = getScopedKeys(STORAGE_SHIFTS, 'clinic_weekly_shifts', locationId);

  try {
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem(storageKey);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length === 7) return parsed;
      }
    }
  } catch (e) {
    console.warn('Error reading shifts from localStorage:', e);
  }

  try {
    const { data } = await supabase
      .from('app_config')
      .select('value')
      .eq('key', configKey)
      .maybeSingle();

    if (data?.value) {
      const parsed = typeof data.value === 'string' ? JSON.parse(data.value) : data.value;
      if (Array.isArray(parsed) && parsed.length === 7) {
        if (typeof window !== 'undefined') {
          localStorage.setItem(storageKey, JSON.stringify(parsed));
        }
        return parsed;
      }
    }
  } catch (err) {
    console.warn('Exception loading shifts from Supabase:', err);
  }

  if (typeof window !== 'undefined') {
    localStorage.setItem(storageKey, JSON.stringify(DEFAULT_WEEKLY_SCHEDULE));
  }
  return DEFAULT_WEEKLY_SCHEDULE;
}

export async function saveWeeklyShifts(
  schedule: DaySchedule[],
  locationId?: string,
  clinicId?: string
): Promise<{ success: boolean; error?: string }> {
  const { effectiveLocationId, storageKey, configKey } = getScopedKeys(
    STORAGE_SHIFTS,
    'clinic_weekly_shifts',
    locationId
  );

  try {
    if (typeof window !== 'undefined') {
      localStorage.setItem(storageKey, JSON.stringify(schedule));
    }

    await supabase.from('app_config').upsert(
      {
        key: configKey,
        value: JSON.stringify(schedule),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'key' }
    );

    // Sync to public.doctor_schedules for this branch's doctors
    try {
      const docIds = await getBranchDoctorIds(effectiveLocationId, clinicId);
      if (docIds.length > 0) {
        const rows: any[] = [];
        for (const docId of docIds) {
          for (const day of schedule) {
            const dow = day.dayOfWeek === 7 ? 0 : day.dayOfWeek;
            const firstShift = day.shifts?.[0];
            const lastShift = day.shifts?.[day.shifts.length - 1];
            rows.push({
              doctor_id: docId,
              day_of_week: dow,
              start_time: firstShift?.startTime ? `${firstShift.startTime}:00` : '09:00:00',
              end_time: lastShift?.endTime ? `${lastShift.endTime}:00` : '17:00:00',
              slot_duration_mins: firstShift?.slotDurationMins || 15,
              buffer_mins: firstShift?.bufferMins ?? 0,
              is_active: Boolean(day.isEnabled && day.shifts && day.shifts.length > 0),
              updated_at: new Date().toISOString(),
            });
          }
        }
        await supabase.from('doctor_schedules').upsert(rows, { onConflict: 'doctor_id,day_of_week' });
      }
    } catch (syncErr) {
      console.warn('doctor_schedules sync warning:', syncErr);
    }

    return { success: true };
  } catch (err: any) {
    console.warn('saveWeeklyShifts error:', err);
    return { success: false, error: err.message || 'Failed to save shifts' };
  }
}

export async function fetchClinicHolidays(locationId?: string): Promise<ClinicHoliday[]> {
  const { effectiveLocationId, storageKey, configKey } = getScopedKeys(
    STORAGE_HOLIDAYS,
    'clinic_holidays',
    locationId
  );

  // Always read fresh from Supabase first so holidays sync across every device/browser
  try {
    const { data, error } = await supabase
      .from('app_config')
      .select('value')
      .eq('key', configKey)
      .maybeSingle();

    if (!error && data?.value) {
      const parsed = typeof data.value === 'string' ? JSON.parse(data.value) : data.value;
      if (Array.isArray(parsed)) {
        if (typeof window !== 'undefined') {
          localStorage.setItem(storageKey, JSON.stringify(parsed));
        }
        return parsed;
      }
    }
  } catch (err) {
    console.warn('Exception loading holidays from Supabase:', err);
  }

  // Offline / network fallback only
  try {
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem(storageKey);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) return parsed;
      }
    }
  } catch (e) {
    console.warn('Error reading holidays from localStorage:', e);
  }

  return effectiveLocationId ? [] : DEFAULT_HOLIDAYS;
}

export interface PartialDayBlock {
  startMins: number;
  endMins: number;
  name: string;
}

function timeToMinutes24or12(raw?: string | null): number | null {
  if (!raw) return null;
  const s = String(raw).trim();
  const m12 = s.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)$/i);
  if (m12) {
    let h = parseInt(m12[1], 10);
    const m = parseInt(m12[2], 10);
    const mer = m12[3].toUpperCase();
    if (mer === 'PM' && h < 12) h += 12;
    if (mer === 'AM' && h === 12) h = 0;
    return h * 60 + m;
  }
  const m24 = s.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (m24) {
    return parseInt(m24[1], 10) * 60 + parseInt(m24[2], 10);
  }
  return null;
}

export function isSlotTimeInPartialBlock(
  timeStr: string,
  blocks: PartialDayBlock[]
): boolean {
  if (!blocks || blocks.length === 0) return false;
  const slotMins = timeToMinutes24or12(timeStr);
  if (slotMins === null) return false;
  return blocks.some((b) => slotMins >= b.startMins && slotMins < b.endMins);
}

/**
 * Fetches partial-day (and full-day) holiday closures for a specific branch & date
 * directly from Supabase `app_config` (so patient portals on other devices always
 * see the latest closures), falling back to localStorage if offline.
 */
export async function fetchHolidayClosuresForDate(
  dateStr: string,
  locationId?: string
): Promise<{ isFullDayHoliday: boolean; reason: string; partialBlocks: PartialDayBlock[] }> {
  const { storageKey, configKey } = getScopedKeys(
    STORAGE_HOLIDAYS,
    'clinic_holidays',
    locationId
  );

  let holidays: ClinicHoliday[] = [];
  let loadedFromDb = false;

  try {
    const keysToTry = configKey !== 'clinic_holidays' ? [configKey, 'clinic_holidays'] : ['clinic_holidays'];
    const { data } = await supabase
      .from('app_config')
      .select('key, value')
      .in('key', keysToTry);

    if (Array.isArray(data) && data.length > 0) {
      const preferred = data.find((r) => r.key === configKey) || data.find((r) => r.key === 'clinic_holidays');
      if (preferred?.value) {
        const parsed = typeof preferred.value === 'string' ? JSON.parse(preferred.value) : preferred.value;
        if (Array.isArray(parsed)) {
          holidays = parsed;
          loadedFromDb = true;
        }
      }
    }
  } catch (err) {
    console.warn('fetchHolidayClosuresForDate DB read error:', err);
  }

  if (!loadedFromDb && typeof window !== 'undefined') {
    try {
      const stored = localStorage.getItem(storageKey) || localStorage.getItem(STORAGE_HOLIDAYS);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) holidays = parsed;
      }
    } catch {
      // ignore parse errors
    }
  }

  const matching = holidays.filter((h) => h && h.date === dateStr);
  const fullDay = matching.find((h) => h.type === 'full-day');
  if (fullDay) {
    return {
      isFullDayHoliday: true,
      reason: fullDay.name || 'Clinic Holiday',
      partialBlocks: [],
    };
  }

  const partialBlocks: PartialDayBlock[] = matching
    .filter((h) => h.type === 'partial-day' && h.startTime && h.endTime)
    .map((h) => {
      const startMins = timeToMinutes24or12(h.startTime);
      const endMins = timeToMinutes24or12(h.endTime);
      if (startMins === null || endMins === null || endMins <= startMins) return null;
      return { startMins, endMins, name: h.name || 'Closed' };
    })
    .filter((b): b is PartialDayBlock => b !== null);

  return { isFullDayHoliday: false, reason: '', partialBlocks };
}

export async function saveClinicHolidays(
  holidays: ClinicHoliday[],
  locationId?: string,
  clinicId?: string
): Promise<{ success: boolean; error?: string }> {
  const { effectiveLocationId, storageKey, configKey } = getScopedKeys(
    STORAGE_HOLIDAYS,
    'clinic_holidays',
    locationId
  );

  try {
    if (typeof window !== 'undefined') {
      localStorage.setItem(storageKey, JSON.stringify(holidays));
    }

    const { error: upsertErr } = await supabase.from('app_config').upsert(
      {
        key: configKey,
        value: JSON.stringify(holidays),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'key' }
    );
    if (upsertErr) {
      console.warn('saveClinicHolidays app_config upsert error:', upsertErr);
      return { success: false, error: upsertErr.message || 'Failed to save holidays to database' };
    }

    // Sync full-day holidays to daily_schedules for this branch's doctors
    try {
      const docIds = await getBranchDoctorIds(effectiveLocationId, clinicId);
      if (docIds.length > 0) {
        const fullDayHolidays = holidays.filter((h) => h.type === 'full-day');
        const activeDates = fullDayHolidays.map((h) => h.date);

        // Clear stale is_holiday flags for dates no longer marked as full-day holidays
        const { data: existingHolidays } = await supabase
          .from('daily_schedules')
          .select('id, date')
          .in('doctor_id', docIds)
          .eq('is_holiday', true);

        const staleIds = (existingHolidays || [])
          .filter((row) => !activeDates.includes(row.date))
          .map((row) => row.id);

        if (staleIds.length > 0) {
          await supabase
            .from('daily_schedules')
            .update({ is_holiday: false, reason: null, updated_at: new Date().toISOString() })
            .in('id', staleIds);
        }

        if (fullDayHolidays.length > 0) {
          const rows = docIds.flatMap((docId) =>
            fullDayHolidays.map((h) => ({
              doctor_id: docId,
              date: h.date,
              is_holiday: true,
              reason: h.name,
              updated_at: new Date().toISOString(),
            }))
          );
          await supabase.from('daily_schedules').upsert(rows, { onConflict: 'doctor_id,date' });
        }
      }
    } catch (syncErr) {
      console.warn('daily_schedules holiday sync warning:', syncErr);
    }

    return { success: true };
  } catch (err: any) {
    console.warn('saveClinicHolidays error:', err);
    return { success: false, error: err.message || 'Failed to save holidays' };
  }
}

export async function fetchQuotaOverrides(locationId?: string): Promise<QuotaOverride[]> {
  const { effectiveLocationId, storageKey, configKey } = getScopedKeys(
    STORAGE_OVERRIDES,
    'clinic_quota_overrides',
    locationId
  );

  // Always read fresh from Supabase first so overrides sync across every device/browser
  try {
    const { data, error } = await supabase
      .from('app_config')
      .select('value')
      .eq('key', configKey)
      .maybeSingle();

    if (!error && data?.value) {
      const parsed = typeof data.value === 'string' ? JSON.parse(data.value) : data.value;
      if (Array.isArray(parsed)) {
        if (typeof window !== 'undefined') {
          localStorage.setItem(storageKey, JSON.stringify(parsed));
        }
        return parsed;
      }
    }
  } catch (err) {
    console.warn('Exception loading overrides from Supabase:', err);
  }

  // Offline / network fallback only
  try {
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem(storageKey);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) return parsed;
      }
    }
  } catch (e) {
    console.warn('Error reading overrides from localStorage:', e);
  }

  return effectiveLocationId ? [] : DEFAULT_OVERRIDES;
}

export async function saveQuotaOverrides(
  overrides: QuotaOverride[],
  locationId?: string,
  clinicId?: string
): Promise<{ success: boolean; error?: string }> {
  const { effectiveLocationId, storageKey, configKey } = getScopedKeys(
    STORAGE_OVERRIDES,
    'clinic_quota_overrides',
    locationId
  );

  try {
    if (typeof window !== 'undefined') {
      localStorage.setItem(storageKey, JSON.stringify(overrides));
    }

    await supabase.from('app_config').upsert(
      {
        key: configKey,
        value: JSON.stringify(overrides),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'key' }
    );

    // Sync date-specific quota overrides to daily_schedules for this branch's doctors
    try {
      const docIds = await getBranchDoctorIds(effectiveLocationId, clinicId);
      if (docIds.length > 0) {
        const activePairs = new Set(overrides.map((o) => `${o.doctorId}::${o.date}`));
        const { data: existingOverrides } = await supabase
          .from('daily_schedules')
          .select('id, doctor_id, date')
          .in('doctor_id', docIds)
          .not('quota_override', 'is', null);

        const staleIds = (existingOverrides || [])
          .filter((row) => !activePairs.has(`${row.doctor_id}::${row.date}`))
          .map((row) => row.id);

        if (staleIds.length > 0) {
          await supabase
            .from('daily_schedules')
            .update({ quota_override: null, updated_at: new Date().toISOString() })
            .in('id', staleIds);
        }
      }

      if (overrides.length > 0) {
        const rows = overrides.map((o) => ({
          doctor_id: o.doctorId,
          date: o.date,
          is_holiday: false,
          quota_override: o.customQuota,
          reason: o.reason || null,
          updated_at: new Date().toISOString(),
        }));
        await supabase.from('daily_schedules').upsert(rows, { onConflict: 'doctor_id,date' });
      }
    } catch (syncErr) {
      console.warn('daily_schedules override sync warning:', syncErr);
    }

    return { success: true };
  } catch (err: any) {
    console.warn('saveQuotaOverrides error:', err);
    return { success: false, error: err.message || 'Failed to save overrides' };
  }
}


export function isHoliday(dateStr: string, holidays: ClinicHoliday[]): ClinicHoliday | undefined {
  if (!dateStr || !holidays) return undefined;
  return holidays.find((h) => h.date === dateStr);
}

export function getDoctorQuotaOverride(
  doctorId: string,
  dateStr: string,
  overrides: QuotaOverride[]
): QuotaOverride | undefined {
  if (!dateStr || !overrides) return undefined;
  return overrides.find((o) => o.doctorId === doctorId && o.date === dateStr);
}

export function getDayScheduleForDate(dateStr: string, schedule: DaySchedule[]): DaySchedule | undefined {
  if (!dateStr || !schedule) return undefined;
  const dateObj = new Date(`${dateStr}T12:00:00Z`);
  const jsDay = dateObj.getUTCDay();
  const dayNum = jsDay === 0 ? 7 : jsDay;
  return schedule.find((d) => d.dayOfWeek === dayNum);
}

