'use client';

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  CalendarDays,
  Clock,
  Calendar,
  Plus,
  Trash2,
  Pencil,
  CheckCircle2,
  AlertCircle,
  X,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  SlidersHorizontal,
  Sun,
  Moon,
  Info,
  Check,
  RotateCcw,
  Sparkles,
  UserCheck,
  Building,
  Timer,
  CalendarCheck,
} from 'lucide-react';
import {
  DaySchedule,
  DoctorShift,
  ClinicHoliday,
  QuotaOverride,
  SLOT_DURATIONS,
  BUFFER_TIMES,
  DEFAULT_WEEKLY_SCHEDULE,
  DEFAULT_HOLIDAYS,
  DEFAULT_OVERRIDES,
  fetchWeeklyShifts,
  saveWeeklyShifts,
  fetchClinicHolidays,
  saveClinicHolidays,
  fetchQuotaOverrides,
  saveQuotaOverrides,
  calculateShiftSlots,
  checkShiftOverlap,
} from '@/lib/scheduleHolidayService';
import { getDoctors } from '@/lib/supabaseService';
import EcgActionLoader from '@/components/loading/EcgActionLoader';

function formatTime12h(hhmm?: string): string {
  if (!hhmm || !hhmm.includes(':')) return hhmm || '';
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return hhmm;
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${period}`;
}

const TIME_OPTIONS_12H: { value: string; label: string }[] = (() => {
  const opts: { value: string; label: string }[] = [];
  for (let mins = 6 * 60; mins <= 23 * 60 + 30; mins += 15) {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    const value = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    opts.push({ value, label: formatTime12h(value) });
  }
  return opts;
})();

function getTimeOptions(currentValue?: string): { value: string; label: string }[] {
  if (!currentValue || TIME_OPTIONS_12H.some((o) => o.value === currentValue)) {
    return TIME_OPTIONS_12H;
  }
  return [...TIME_OPTIONS_12H, { value: currentValue, label: formatTime12h(currentValue) }].sort((a, b) =>
    a.value.localeCompare(b.value)
  );
}
import { DbDoctor } from '@/types/database';

interface DoctorScheduleHolidayManagerProps {
  locationId?: string;
  clinicId?: string;
  branchName?: string;
}

export function DoctorScheduleHolidayManager({
  locationId,
  clinicId,
  branchName,
}: DoctorScheduleHolidayManagerProps) {
  const effectiveLocationId =
    locationId ||
    (typeof window !== 'undefined' ? localStorage.getItem('healthsync_active_location_id') || undefined : undefined);

  const [activeTab, setActiveTab] = useState<'shifts' | 'calendar' | 'overrides'>('shifts');
  const [selectedDayFilter, setSelectedDayFilter] = useState<number | 'all'>(() => {
    const jsDay = new Date().getDay();
    return jsDay === 0 ? 7 : jsDay;
  });
  const [holidayListFilter, setHolidayListFilter] = useState<'all' | 'month'>('all');
  const [overrideDoctorFilter, setOverrideDoctorFilter] = useState<string>('all');

  const [weeklySchedule, setWeeklySchedule] = useState<DaySchedule[]>(DEFAULT_WEEKLY_SCHEDULE);
  const [holidays, setHolidays] = useState<ClinicHoliday[]>(DEFAULT_HOLIDAYS);
  const [quotaOverrides, setQuotaOverrides] = useState<QuotaOverride[]>(DEFAULT_OVERRIDES);
  const [doctors, setDoctors] = useState<DbDoctor[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [hasUnsavedShifts, setHasUnsavedShifts] = useState(false);

  const [currentMonth, setCurrentMonth] = useState<Date>(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedDate, setSelectedDate] = useState<string>(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  const [isMonthPickerOpen, setIsMonthPickerOpen] = useState(false);
  const [pickerYear, setPickerYear] = useState<number>(() => new Date().getFullYear());
  const monthPickerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isMonthPickerOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (monthPickerRef.current && !monthPickerRef.current.contains(e.target as Node)) {
        setIsMonthPickerOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsMonthPickerOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [isMonthPickerOpen]);

  const [toastMessage, setToastMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const showToast = (type: 'success' | 'error', text: string) => {
    setToastMessage({ type, text });
    setTimeout(() => setToastMessage(null), 3500);
  };

  const [isHolidayModalOpen, setIsHolidayModalOpen] = useState(false);
  const [editingHoliday, setEditingHoliday] = useState<ClinicHoliday | null>(null);
  const [holidayFormDate, setHolidayFormDate] = useState('');
  const [holidayFormName, setHolidayFormName] = useState('');
  const [holidayFormDesc, setHolidayFormDesc] = useState('');
  const [holidayFormType, setHolidayFormType] = useState<'full-day' | 'partial-day'>('full-day');
  const [holidayFormStart, setHolidayFormStart] = useState('14:00');
  const [holidayFormEnd, setHolidayFormEnd] = useState('18:00');
  const [holidayFormError, setHolidayFormError] = useState('');
  const [holidayToDelete, setHolidayToDelete] = useState<ClinicHoliday | null>(null);

  const [isOverrideModalOpen, setIsOverrideModalOpen] = useState(false);
  const [editingOverride, setEditingOverride] = useState<QuotaOverride | null>(null);
  const [overrideFormDoctorId, setOverrideFormDoctorId] = useState('');
  const [overrideFormDate, setOverrideFormDate] = useState('');
  const [overrideFormQuota, setOverrideFormQuota] = useState(40);
  const [overrideFormReason, setOverrideFormReason] = useState('');
  const [overrideFormError, setOverrideFormError] = useState('');
  const [overrideToDelete, setOverrideToDelete] = useState<QuotaOverride | null>(null);

  const loadInitialData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [shiftsData, holidaysData, overridesData, docsData] = await Promise.all([
        fetchWeeklyShifts(effectiveLocationId),
        fetchClinicHolidays(effectiveLocationId),
        fetchQuotaOverrides(effectiveLocationId),
        getDoctors(clinicId, effectiveLocationId),
      ]);

      setWeeklySchedule(shiftsData);
      setHasUnsavedShifts(false);
      setHolidays(holidaysData);
      setQuotaOverrides(overridesData);
      setDoctors(docsData);
      setOverrideDoctorFilter('all');

      if (docsData.length > 0) {
        setOverrideFormDoctorId((prev) =>
          prev && docsData.some((d) => d.id === prev) ? prev : docsData[0].id
        );
      } else {
        setOverrideFormDoctorId('');
      }
    } catch (err) {
      console.warn('Error loading schedule & holiday data:', err);
    } finally {
      setIsLoading(false);
    }
  }, [effectiveLocationId, clinicId]);

  useEffect(() => {
    loadInitialData();
  }, [loadInitialData]);

  const totalWeeklyCapacity = useMemo(() => {
    return weeklySchedule.reduce((acc, day) => {
      if (!day.isEnabled) return acc;
      const daySlots = day.shifts.reduce((sAcc, s) => sAcc + calculateShiftSlots(s), 0);
      return acc + daySlots;
    }, 0);
  }, [weeklySchedule]);

  const activeDaysCount = useMemo(() => {
    return weeklySchedule.filter((d) => d.isEnabled).length;
  }, [weeklySchedule]);

  const handleToggleDay = (dayOfWeek: number) => {
    setHasUnsavedShifts(true);
    setWeeklySchedule((prev) =>
      prev.map((day) =>
        day.dayOfWeek === dayOfWeek ? { ...day, isEnabled: !day.isEnabled } : day
      )
    );
  };

  const handleUpdateShift = (
    dayOfWeek: number,
    shiftId: string,
    updates: Partial<DoctorShift>
  ) => {
    setHasUnsavedShifts(true);
    setWeeklySchedule((prev) =>
      prev.map((day) => {
        if (day.dayOfWeek !== dayOfWeek) return day;
        return {
          ...day,
          shifts: day.shifts.map((s) => (s.id === shiftId ? { ...s, ...updates } : s)),
        };
      })
    );
  };

  const handleAddShift = (dayOfWeek: number) => {
    setHasUnsavedShifts(true);
    setWeeklySchedule((prev) =>
      prev.map((day) => {
        if (day.dayOfWeek !== dayOfWeek) return day;

        const presets = [
          { key: 'morning', name: 'Morning OPD', startTime: '09:00', endTime: '13:00' },
          { key: 'afternoon', name: 'Afternoon OPD', startTime: '14:00', endTime: '16:30' },
          { key: 'evening', name: 'Evening Clinic', startTime: '16:30', endTime: '20:00' },
        ];

        const availablePreset = presets.find((preset) => {
          const nameTaken = day.shifts.some((s) =>
            s.name.toLowerCase().includes(preset.key)
          );
          const timeOverlaps = checkShiftOverlap(
            { startTime: preset.startTime, endTime: preset.endTime },
            day.shifts
          );
          return !nameTaken && !timeOverlaps;
        });

        const fallbackStart = !checkShiftOverlap(
          { startTime: '20:00', endTime: '22:00' },
          day.shifts
        )
          ? { startTime: '20:00', endTime: '22:00' }
          : { startTime: '07:00', endTime: '09:00' };

        const chosen = availablePreset || {
          name: `Session ${day.shifts.length + 1}`,
          ...fallbackStart,
        };

        const newShift: DoctorShift = {
          id: `${day.dayName.toLowerCase().slice(0, 3)}-${Date.now()}`,
          name: chosen.name,
          startTime: chosen.startTime,
          endTime: chosen.endTime,
          slotDurationMins: 15,
          bufferMins: 5,
        };

        const updatedShifts = [...day.shifts, newShift].sort((a, b) =>
          a.startTime.localeCompare(b.startTime)
        );
        return { ...day, shifts: updatedShifts };
      })
    );
  };

  const handleRemoveShift = (dayOfWeek: number, shiftId: string) => {
    setHasUnsavedShifts(true);
    setWeeklySchedule((prev) =>
      prev.map((day) => {
        if (day.dayOfWeek !== dayOfWeek) return day;
        return {
          ...day,
          shifts: day.shifts.filter((s) => s.id !== shiftId),
        };
      })
    );
  };

  const handleSaveShifts = async () => {
    for (const day of weeklySchedule) {
      if (!day.isEnabled) continue;
      for (const shift of day.shifts) {
        if (shift.startTime >= shift.endTime) {
          showToast('error', `Invalid timings in ${day.dayName} (${shift.name}): End time must be after Start time.`);
          return;
        }
      }
      for (let i = 0; i < day.shifts.length; i++) {
        for (let j = i + 1; j < day.shifts.length; j++) {
          if (checkShiftOverlap(day.shifts[i], [day.shifts[j]])) {
            showToast('error', `Shift overlap detected on ${day.dayName} between "${day.shifts[i].name}" and "${day.shifts[j].name}".`);
            return;
          }
        }
      }
    }

    setIsSaving(true);
    const res = await saveWeeklyShifts(weeklySchedule, effectiveLocationId, clinicId);
    setIsSaving(false);
    if (res.success) {
      setHasUnsavedShifts(false);
      showToast('success', 'Weekly clinic hours saved.');
    } else {
      showToast('error', res.error || 'Could not save weekly hours.');
    }
  };

  const handleResetShiftsToDefault = () => {
    if (window.confirm('Reset weekly hours back to default (Mon–Fri Morning, Afternoon & Evening; Sat open; Sun closed)?')) {
      setWeeklySchedule(DEFAULT_WEEKLY_SCHEDULE);
      setHasUnsavedShifts(false);
      saveWeeklyShifts(DEFAULT_WEEKLY_SCHEDULE, effectiveLocationId, clinicId);
      showToast('success', 'Weekly hours reset to default.');
    }
  };

  const calendarYear = currentMonth.getFullYear();
  const calendarMonthIndex = currentMonth.getMonth();

  const monthName = currentMonth.toLocaleString('en-US', { month: 'long', year: 'numeric' });

  const prevMonth = () => {
    setCurrentMonth(new Date(calendarYear, calendarMonthIndex - 1, 1));
  };

  const nextMonth = () => {
    setCurrentMonth(new Date(calendarYear, calendarMonthIndex + 1, 1));
  };

  const goToToday = () => {
    const now = new Date();
    setCurrentMonth(new Date(now.getFullYear(), now.getMonth(), 1));
    setSelectedDate(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`);
  };

  const handleJumpToDate = (dateStr: string) => {
    if (!dateStr) return;
    setSelectedDate(dateStr);
    const parts = dateStr.split('-');
    if (parts.length === 3) {
      const y = parseInt(parts[0], 10);
      const m = parseInt(parts[1], 10) - 1;
      if (!Number.isNaN(y) && !Number.isNaN(m)) {
        setCurrentMonth(new Date(y, m, 1));
      }
    }
  };

  const calendarGridDays = useMemo(() => {
    const firstDay = new Date(calendarYear, calendarMonthIndex, 1);
    const lastDay = new Date(calendarYear, calendarMonthIndex + 1, 0);
    const daysInMonth = lastDay.getDate();

    let startingDayIndex = firstDay.getDay() - 1;
    if (startingDayIndex === -1) startingDayIndex = 6;

    const days: ({
      dayNumber: number;
      dateStr: string;
      isCurrentMonth: boolean;
      isToday: boolean;
      holiday?: ClinicHoliday;
      overrides: QuotaOverride[];
      isNonWorkingDay: boolean;
    } | null)[] = [];

    for (let i = 0; i < startingDayIndex; i++) {
      days.push(null);
    }

    const todayStr = (() => {
      const now = new Date();
      return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    })();

    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${calendarYear}-${String(calendarMonthIndex + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const dayDate = new Date(calendarYear, calendarMonthIndex, d);
      let jsDay = dayDate.getDay();
      const scheduleDayNum = jsDay === 0 ? 7 : jsDay;
      const daySchedule = weeklySchedule.find((w) => w.dayOfWeek === scheduleDayNum);
      const isNonWorkingDay = !daySchedule || !daySchedule.isEnabled;

      const holiday = holidays.find((h) => h.date === dateStr);
      const dayOverrides = quotaOverrides.filter((o) => o.date === dateStr);

      days.push({
        dayNumber: d,
        dateStr,
        isCurrentMonth: true,
        isToday: dateStr === todayStr,
        holiday,
        overrides: dayOverrides,
        isNonWorkingDay,
      });
    }

    return days;
  }, [calendarYear, calendarMonthIndex, holidays, quotaOverrides, weeklySchedule]);

  const handleOpenAddHoliday = (prefillDate?: string) => {
    setEditingHoliday(null);
    setHolidayFormDate(prefillDate || selectedDate || '2026-11-26');
    setHolidayFormName('');
    setHolidayFormDesc('');
    setHolidayFormType('full-day');
    setHolidayFormStart('14:00');
    setHolidayFormEnd('18:00');
    setHolidayFormError('');
    setIsHolidayModalOpen(true);
  };

  const handleOpenEditHoliday = (hol: ClinicHoliday) => {
    setEditingHoliday(hol);
    setHolidayFormDate(hol.date);
    setHolidayFormName(hol.name);
    setHolidayFormDesc(hol.description || '');
    setHolidayFormType(hol.type);
    setHolidayFormStart(hol.startTime || '14:00');
    setHolidayFormEnd(hol.endTime || '18:00');
    setHolidayFormError('');
    setIsHolidayModalOpen(true);
  };

  const handleSaveHoliday = async (e: React.FormEvent) => {
    e.preventDefault();
    setHolidayFormError('');

    if (!holidayFormDate) {
      setHolidayFormError('Please select a valid holiday date.');
      return;
    }
    if (!holidayFormName.trim()) {
      setHolidayFormError('Holiday name or occasion description is required.');
      return;
    }
    if (holidayFormType === 'partial-day') {
      if (!holidayFormStart || !holidayFormEnd) {
        setHolidayFormError('Please specify both start and end times for partial-day holiday.');
        return;
      }
      if (holidayFormStart >= holidayFormEnd) {
        setHolidayFormError('Partial-day end time must be later than start time.');
        return;
      }
    }

    const newHoliday: ClinicHoliday = {
      id: editingHoliday ? editingHoliday.id : `hol-${Date.now()}`,
      date: holidayFormDate,
      name: holidayFormName.trim(),
      description: holidayFormDesc.trim() || undefined,
      type: holidayFormType,
      startTime: holidayFormType === 'partial-day' ? holidayFormStart : undefined,
      endTime: holidayFormType === 'partial-day' ? holidayFormEnd : undefined,
      createdAt: editingHoliday?.createdAt || new Date().toISOString(),
    };

    let updatedList: ClinicHoliday[];
    if (editingHoliday) {
      updatedList = holidays.map((h) => (h.id === editingHoliday.id ? newHoliday : h));
    } else {
      updatedList = [...holidays.filter((h) => h.id !== newHoliday.id), newHoliday];
    }

    setHolidays(updatedList);
    setIsHolidayModalOpen(false);
    const res = await saveClinicHolidays(updatedList, effectiveLocationId, clinicId);
    if (res.success) {
      showToast('success', editingHoliday ? 'Holiday updated successfully.' : 'New holiday added to clinic calendar.');
    } else {
      showToast('error', res.error || 'Failed to persist holiday.');
    }
  };

  const handleDeleteHoliday = async (hol: ClinicHoliday) => {
    const updated = holidays.filter((h) => h.id !== hol.id);
    setHolidays(updated);
    setHolidayToDelete(null);
    const res = await saveClinicHolidays(updated, effectiveLocationId, clinicId);
    if (res.success) {
      showToast('success', `Holiday "${hol.name}" removed from calendar.`);
    } else {
      showToast('error', res.error || 'Failed to delete holiday.');
    }
  };

  const handleOpenAddOverride = (prefillDate?: string) => {
    setEditingOverride(null);
    setOverrideFormDoctorId(doctors[0]?.id || 'doc-default');
    setOverrideFormDate(prefillDate || selectedDate || '2026-11-14');
    setOverrideFormQuota(doctors[0]?.daily_quota || 40);
    setOverrideFormReason('');
    setOverrideFormError('');
    setIsOverrideModalOpen(true);
  };

  const handleOpenEditOverride = (ovr: QuotaOverride) => {
    setEditingOverride(ovr);
    setOverrideFormDoctorId(ovr.doctorId);
    setOverrideFormDate(ovr.date);
    setOverrideFormQuota(ovr.customQuota);
    setOverrideFormReason(ovr.reason || '');
    setOverrideFormError('');
    setIsOverrideModalOpen(true);
  };

  const handleSaveOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    setOverrideFormError('');

    if (!overrideFormDoctorId) {
      setOverrideFormError('Please select a doctor.');
      return;
    }
    if (!overrideFormDate) {
      setOverrideFormError('Please select an override date.');
      return;
    }
    if (overrideFormQuota < 1 || overrideFormQuota > 200) {
      setOverrideFormError('Custom quota must be between 1 and 200 patients.');
      return;
    }

    const matchedDoc = doctors.find((d) => d.id === overrideFormDoctorId);
    const doctorName = matchedDoc ? matchedDoc.full_name : 'Dr. Attending';

    const newOverride: QuotaOverride = {
      id: editingOverride ? editingOverride.id : `ovr-${Date.now()}`,
      doctorId: overrideFormDoctorId,
      doctorName,
      date: overrideFormDate,
      customQuota: overrideFormQuota,
      reason: overrideFormReason.trim() || undefined,
      createdAt: editingOverride?.createdAt || new Date().toISOString(),
    };

    let updatedList: QuotaOverride[];
    if (editingOverride) {
      updatedList = quotaOverrides.map((o) => (o.id === editingOverride.id ? newOverride : o));
    } else {
      updatedList = [
        ...quotaOverrides.filter((o) => !(o.doctorId === newOverride.doctorId && o.date === newOverride.date)),
        newOverride,
      ];
    }

    setQuotaOverrides(updatedList);
    setIsOverrideModalOpen(false);
    const res = await saveQuotaOverrides(updatedList, effectiveLocationId, clinicId);
    if (res.success) {
      showToast('success', editingOverride ? 'Quota override updated.' : `Date quota overridden for ${doctorName}.`);
    } else {
      showToast('error', res.error || 'Failed to save quota override.');
    }
  };

  const handleDeleteOverride = async (ovr: QuotaOverride) => {
    const updated = quotaOverrides.filter((o) => o.id !== ovr.id);
    setQuotaOverrides(updated);
    setOverrideToDelete(null);
    const res = await saveQuotaOverrides(updated, effectiveLocationId, clinicId);
    if (res.success) {
      showToast('success', `Quota override for ${ovr.doctorName} on ${ovr.date} removed.`);
    } else {
      showToast('error', res.error || 'Failed to delete quota override.');
    }
  };

  return (
    <div className="space-y-4">
      <EcgActionLoader
        isLoading={isLoading || isSaving}
        text={
          isSaving
            ? 'Saving schedule...'
            : branchName
              ? `Loading ${branchName} schedule...`
              : 'Loading schedule...'
        }
      />
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className={`fixed top-5 right-5 z-50 flex items-center gap-2.5 px-4 py-3 rounded-2xl shadow-xl border text-xs font-bold ${
              toastMessage.type === 'success'
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200 shadow-emerald-500/10'
                : 'bg-rose-50 text-rose-800 border-rose-200 shadow-rose-500/10'
            }`}
          >
            {toastMessage.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0" />
            )}
            <span>{toastMessage.text}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Editorial Header */}
      <div className="bg-white rounded-2xl border border-[#ECEEF2] p-5 sm:p-6 shadow-2xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400 block">
              {branchName ? `${branchName} • ` : ''}{activeDaysCount} Open Days • {totalWeeklyCapacity} Appointments/Week
            </span>
            <h2 className="mt-1 text-base sm:text-lg font-semibold text-[#16191E]">
              Clinic Hours, Holidays &amp; Daily Limits
            </h2>
            <p className="text-xs text-slate-500 mt-1 max-w-xl">
              Set your regular weekly opening hours, mark clinic holidays, and adjust patient limits for special days.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap self-start lg:self-auto">
            <div className="sm:hidden w-full">
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Choose Section
              </label>
              <select
                value={activeTab}
                onChange={(e) => setActiveTab(e.target.value as 'shifts' | 'calendar' | 'overrides')}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500"
              >
                <option value="shifts">Weekly Hours</option>
                <option value="calendar">Holidays ({holidays.length})</option>
                <option value="overrides">Special Day Limits ({quotaOverrides.length})</option>
              </select>
            </div>

            <div className="hidden sm:flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => setActiveTab('shifts')}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-medium transition cursor-pointer border ${
                  activeTab === 'shifts'
                    ? 'bg-[#2563EB] text-white border-[#2563EB] shadow-2xs'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                <span>Weekly Hours</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('calendar')}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-medium transition cursor-pointer border ${
                  activeTab === 'calendar'
                    ? 'bg-[#2563EB] text-white border-[#2563EB] shadow-2xs'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <Calendar className="w-3.5 h-3.5" />
                <span>Holidays</span>
                {holidays.length > 0 && (
                  <span
                    className={`ml-0.5 px-1.5 py-0.2 rounded-full text-[10px] font-medium ${
                      activeTab === 'calendar' ? 'bg-white/20 text-white' : 'bg-rose-50 text-rose-700'
                    }`}
                  >
                    {holidays.length}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('overrides')}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-medium transition cursor-pointer border ${
                  activeTab === 'overrides'
                    ? 'bg-[#2563EB] text-white border-[#2563EB] shadow-2xs'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Special Day Limits</span>
                {quotaOverrides.length > 0 && (
                  <span
                    className={`ml-0.5 px-1.5 py-0.2 rounded-full text-[10px] font-medium ${
                      activeTab === 'overrides' ? 'bg-white/20 text-white' : 'bg-blue-50 text-blue-700'
                    }`}
                  >
                    {quotaOverrides.length}
                  </span>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>

      {activeTab === 'shifts' && (
        <div className="space-y-4">
          <div className="bg-white border border-[#ECEEF2] rounded-2xl p-4 sm:p-5 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-xl px-3 py-2">
                <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <select
                  value={selectedDayFilter}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSelectedDayFilter(val === 'all' ? 'all' : Number(val));
                  }}
                  className="bg-transparent text-xs font-medium text-slate-800 focus:outline-none cursor-pointer pr-1"
                >
                  {weeklySchedule.map((d) => {
                    const count = d.isEnabled
                      ? d.shifts.reduce((acc, s) => acc + calculateShiftSlots(s), 0)
                      : 0;
                    return (
                      <option key={d.dayOfWeek} value={d.dayOfWeek}>
                        {d.dayName} ({d.isEnabled ? `Open • ${count} visits` : 'Closed'})
                      </option>
                    );
                  })}
                  <option value="all">All 7 Days</option>
                </select>
              </div>

              <span className="text-xs text-slate-400">
                {activeDaysCount} open days • {totalWeeklyCapacity} visits/week
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-slate-100 text-slate-600">
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    activeDaysCount > 0 ? 'bg-blue-500' : 'bg-slate-400'
                  }`}
                />
                {activeDaysCount > 0 ? 'Custom Branch Schedule' : 'Using Clinic Default'}
              </span>
            </div>

            <div className="flex items-center gap-2 self-start sm:self-auto">
              <button
                type="button"
                onClick={handleResetShiftsToDefault}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 transition cursor-pointer"
                title="Reset to default clinic hours"
              >
                <RotateCcw className="w-3.5 h-3.5 text-slate-400" />
                <span>Reset</span>
              </button>
            </div>
          </div>

          <div className="space-y-3">
            {weeklySchedule
              .filter((day) => selectedDayFilter === 'all' || day.dayOfWeek === selectedDayFilter)
              .map((day) => {
              const daySlots = day.isEnabled
                ? day.shifts.reduce((acc, s) => acc + calculateShiftSlots(s), 0)
                : 0;

              return (
                <div
                  key={day.dayOfWeek}
                  className="bg-white rounded-2xl border border-[#ECEEF2] shadow-2xs transition-all"
                >
                  <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100">
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => handleToggleDay(day.dayOfWeek)}
                        className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors cursor-pointer p-0.5 flex-shrink-0 ${
                          day.isEnabled ? 'bg-[#2563EB]' : 'bg-slate-200'
                        }`}
                        title={day.isEnabled ? 'Mark as Closed' : 'Mark as Open'}
                      >
                        <motion.span
                          layout
                          transition={{ type: 'spring', damping: 25, stiffness: 500 }}
                          className={`block h-4 w-4 rounded-full bg-white shadow-xs ${
                            day.isEnabled ? 'translate-x-4' : 'translate-x-0'
                          }`}
                        />
                      </button>

                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-slate-800">{day.dayName}</span>
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                day.isEnabled ? 'bg-emerald-500' : 'bg-slate-300'
                              }`}
                            />
                            {day.isEnabled ? 'Open' : 'Closed'}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          {day.isEnabled
                            ? `${day.shifts.length} ${day.shifts.length === 1 ? 'session' : 'sessions'} • ${daySlots} visits`
                            : 'Closed on this day'}
                        </p>
                      </div>
                    </div>

                    {day.isEnabled && (
                      <button
                        type="button"
                        onClick={() => handleAddShift(day.dayOfWeek)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 transition cursor-pointer self-end sm:self-auto"
                      >
                        <Plus className="w-3.5 h-3.5 text-slate-400" />
                        <span>Add Session</span>
                      </button>
                    )}
                  </div>

                  {day.isEnabled && (
                    <div className="p-4 sm:p-5 space-y-2.5">
                      {day.shifts.length === 0 ? (
                        <div className="text-center py-6 bg-slate-50/50 rounded-xl border border-dashed border-slate-200">
                          <p className="text-xs text-slate-400">No sessions added for {day.dayName}.</p>
                          <button
                            type="button"
                            onClick={() => handleAddShift(day.dayOfWeek)}
                            className="mt-2 text-xs font-medium text-slate-700 hover:underline cursor-pointer inline-flex items-center gap-1"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            Add first session
                          </button>
                        </div>
                      ) : (
                        day.shifts.map((shift, idx) => {
                          const slots = calculateShiftSlots(shift);
                          const isInvalidTime = shift.startTime >= shift.endTime;
                          const hasOverlap = checkShiftOverlap(shift, day.shifts, shift.id);

                          return (
                            <div
                              key={shift.id}
                              className={`p-3.5 rounded-xl border transition-all ${
                                isInvalidTime || hasOverlap
                                  ? 'bg-rose-50/30 border-rose-200'
                                  : 'bg-slate-50/40 border-slate-100 hover:border-slate-200'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2 mb-3">
                                <div className="flex items-center gap-2">
                                  <span className="w-5 h-5 rounded-md bg-slate-200/70 text-slate-600 text-[10px] font-medium flex items-center justify-center">
                                    {idx + 1}
                                  </span>
                                  <input
                                    type="text"
                                    value={shift.name}
                                    onChange={(e) =>
                                      handleUpdateShift(day.dayOfWeek, shift.id, { name: e.target.value })
                                    }
                                    placeholder="Session name"
                                    className="text-xs font-semibold text-slate-800 bg-transparent border-b border-transparent hover:border-slate-300 focus:border-slate-400 focus:outline-none px-1 py-0.5"
                                  />
                                </div>

                                <div className="flex items-center gap-2">
                                  <span className="text-[11px] font-medium text-slate-400">
                                    {slots} visits
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveShift(day.dayOfWeek, shift.id)}
                                    className="p-1 text-slate-400 hover:text-rose-600 hover:bg-slate-100 rounded-lg transition cursor-pointer"
                                    title="Remove session"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>

                              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                                <div>
                                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                                    Start
                                  </label>
                                  <select
                                    value={shift.startTime}
                                    onChange={(e) =>
                                      handleUpdateShift(day.dayOfWeek, shift.id, { startTime: e.target.value })
                                    }
                                    className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-800 focus:outline-none focus:border-slate-400 cursor-pointer"
                                  >
                                    {getTimeOptions(shift.startTime).map((opt) => (
                                      <option key={opt.value} value={opt.value}>
                                        {opt.label}
                                      </option>
                                    ))}
                                  </select>
                                </div>

                                <div>
                                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                                    End
                                  </label>
                                  <select
                                    value={shift.endTime}
                                    onChange={(e) =>
                                      handleUpdateShift(day.dayOfWeek, shift.id, { endTime: e.target.value })
                                    }
                                    className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-800 focus:outline-none focus:border-slate-400 cursor-pointer"
                                  >
                                    {getTimeOptions(shift.endTime).map((opt) => (
                                      <option key={opt.value} value={opt.value}>
                                        {opt.label}
                                      </option>
                                    ))}
                                  </select>
                                </div>

                                <div>
                                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                                    Visit Length
                                  </label>
                                  <select
                                    value={shift.slotDurationMins}
                                    onChange={(e) =>
                                      handleUpdateShift(day.dayOfWeek, shift.id, {
                                        slotDurationMins: Number(e.target.value),
                                      })
                                    }
                                    className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-800 focus:outline-none focus:border-slate-400 cursor-pointer"
                                  >
                                    {SLOT_DURATIONS.map((dur) => (
                                      <option key={dur} value={dur}>
                                        {dur} mins
                                      </option>
                                    ))}
                                  </select>
                                </div>

                                <div>
                                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                                    Break
                                  </label>
                                  <select
                                    value={shift.bufferMins}
                                    onChange={(e) =>
                                      handleUpdateShift(day.dayOfWeek, shift.id, {
                                        bufferMins: Number(e.target.value),
                                      })
                                    }
                                    className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-800 focus:outline-none focus:border-slate-400 cursor-pointer"
                                  >
                                    {BUFFER_TIMES.map((b) => (
                                      <option key={b} value={b}>
                                        {b === 0 ? 'No break' : `${b} mins`}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              </div>

                              {isInvalidTime && (
                                <p className="text-[11px] font-medium text-rose-600 mt-2 flex items-center gap-1">
                                  <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
                                  End time must be later than start time.
                                </p>
                              )}
                              {hasOverlap && (
                                <p className="text-[11px] font-medium text-rose-600 mt-2 flex items-center gap-1">
                                  <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
                                  Overlaps with another session on {day.dayName}.
                                </p>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {activeTab === 'calendar' && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl p-4 sm:p-5 border border-[#ECEEF2] shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative" ref={monthPickerRef}>
                <button
                  type="button"
                  onClick={() => {
                    setPickerYear(calendarYear);
                    setIsMonthPickerOpen((prev) => !prev);
                  }}
                  className="inline-flex items-center justify-between gap-3 min-w-[200px] px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-800 hover:bg-slate-50 transition cursor-pointer"
                >
                  <span className="flex items-center gap-2 truncate">
                    <CalendarDays className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="truncate">{monthName}</span>
                  </span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform duration-200 ${
                      isMonthPickerOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {isMonthPickerOpen && (
                  <div className="absolute left-0 top-full z-50 mt-1.5 w-[300px] sm:w-[390px] bg-white border border-slate-200 rounded-2xl shadow-xl p-4">
                    <div className="flex flex-col sm:flex-row gap-4">
                      <div className="w-full sm:w-32 flex-shrink-0">
                        <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
                          Quick Select
                        </h4>
                        <div className="flex flex-wrap sm:flex-col gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              goToToday();
                              setIsMonthPickerOpen(false);
                            }}
                            className="rounded-lg bg-slate-100 px-3 py-1.5 text-left text-xs font-medium text-slate-700 hover:bg-slate-200/70 transition cursor-pointer"
                          >
                            This Month
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const now = new Date();
                              setCurrentMonth(new Date(now.getFullYear(), now.getMonth() + 1, 1));
                              setIsMonthPickerOpen(false);
                            }}
                            className="rounded-lg bg-slate-100 px-3 py-1.5 text-left text-xs font-medium text-slate-700 hover:bg-slate-200/70 transition cursor-pointer"
                          >
                            Next Month
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const now = new Date();
                              setCurrentMonth(new Date(now.getFullYear(), now.getMonth() + 2, 1));
                              setIsMonthPickerOpen(false);
                            }}
                            className="rounded-lg bg-slate-100 px-3 py-1.5 text-left text-xs font-medium text-slate-700 hover:bg-slate-200/70 transition cursor-pointer"
                          >
                            In 2 Months
                          </button>
                        </div>
                      </div>

                      <div className="flex-1">
                        <div className="flex items-center justify-between mb-2">
                          <button
                            type="button"
                            onClick={() => setPickerYear((y) => y - 1)}
                            className="p-1 rounded-lg hover:bg-slate-100 text-slate-500 transition cursor-pointer"
                          >
                            <ChevronLeft className="w-3.5 h-3.5" />
                          </button>
                          <span className="text-xs font-semibold text-slate-800">{pickerYear}</span>
                          <button
                            type="button"
                            onClick={() => setPickerYear((y) => y + 1)}
                            className="p-1 rounded-lg hover:bg-slate-100 text-slate-500 transition cursor-pointer"
                          >
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="grid grid-cols-3 gap-1.5">
                          {['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].map(
                            (mLabel, mIdx) => {
                              const isCurrentSelection =
                                pickerYear === calendarYear && mIdx === calendarMonthIndex;
                              return (
                                <button
                                  key={mLabel}
                                  type="button"
                                  onClick={() => {
                                    setCurrentMonth(new Date(pickerYear, mIdx, 1));
                                    setIsMonthPickerOpen(false);
                                  }}
                                  className={`py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                                    isCurrentSelection
                                      ? 'bg-slate-900 text-white'
                                      : 'text-slate-700 hover:bg-slate-100'
                                  }`}
                                >
                                  {mLabel}
                                </button>
                              );
                            }
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                      <label className="text-[11px] font-medium text-slate-500">Jump to date</label>
                      <input
                        type="date"
                        value={selectedDate}
                        onChange={(e) => {
                          handleJumpToDate(e.target.value);
                          setIsMonthPickerOpen(false);
                        }}
                        className="px-2.5 py-1 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 focus:outline-none cursor-pointer"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="flex items-center space-x-1 bg-slate-100 rounded-xl p-1">
                <button
                  type="button"
                  onClick={prevMonth}
                  className="p-1.5 hover:bg-white rounded-lg text-slate-600 hover:text-slate-900 transition cursor-pointer"
                  title="Previous Month"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={goToToday}
                  className="px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-white rounded-lg transition cursor-pointer"
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={nextMonth}
                  className="p-1.5 hover:bg-white rounded-lg text-slate-600 hover:text-slate-900 transition cursor-pointer"
                  title="Next Month"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2 self-start sm:self-auto">
              <button
                type="button"
                onClick={() => handleOpenAddOverride(selectedDate)}
                className="inline-flex items-center gap-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-medium px-3.5 py-2 rounded-xl transition cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-slate-500" />
                <span>Change Day Limit</span>
              </button>

              <button
                type="button"
                onClick={() => handleOpenAddHoliday(selectedDate)}
                className="inline-flex items-center gap-1.5 bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-medium px-3.5 py-2 rounded-xl transition cursor-pointer shadow-2xs"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Holiday</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
            <div className="xl:col-span-7 bg-white rounded-2xl p-4 sm:p-5 border border-[#ECEEF2] shadow-2xs">
              <div className="grid grid-cols-7 gap-1.5 mb-2">
                {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
                  <div key={d} className="text-center text-[11px] font-medium text-slate-400 py-1">
                    {d}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1.5">
                {calendarGridDays.map((cell, idx) => {
                  if (!cell) {
                    return <div key={`empty-${idx}`} className="min-h-[54px] rounded-xl" />;
                  }

                  const isSelected = cell.dateStr === selectedDate;
                  const hasHoliday = Boolean(cell.holiday);

                  return (
                    <div
                      key={cell.dateStr}
                      onClick={() => setSelectedDate(cell.dateStr)}
                      className={`min-h-[54px] p-1.5 rounded-xl border transition-all cursor-pointer flex flex-col justify-between ${
                        isSelected
                          ? 'border-slate-900 bg-slate-50'
                          : 'border-slate-100 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span
                          className={`text-xs font-medium rounded-md px-1.5 py-0.5 ${
                            cell.isToday
                              ? 'bg-[#2563EB] text-white'
                              : cell.isNonWorkingDay
                              ? 'text-slate-300'
                              : 'text-slate-700'
                          }`}
                        >
                          {cell.dayNumber}
                        </span>
                        {(hasHoliday || cell.overrides.length > 0) && (
                          <span className="flex items-center gap-1 pr-0.5">
                            {hasHoliday && <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />}
                            {cell.overrides.length > 0 && <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />}
                          </span>
                        )}
                      </div>

                      <div className="mt-1">
                        {cell.holiday && (
                          <div
                            className="text-[10px] font-medium text-slate-600 truncate px-0.5"
                            title={`${cell.holiday.name} (${cell.holiday.type})`}
                          >
                            {cell.holiday.name}
                          </div>
                        )}
                        {!cell.holiday && cell.overrides.length > 0 && (
                          <div className="text-[10px] font-medium text-slate-500 truncate px-0.5">
                            {cell.overrides.length} limit{cell.overrides.length > 1 ? 's' : ''}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="xl:col-span-5">
              <div className="bg-white rounded-2xl p-4 sm:p-5 border border-[#ECEEF2] shadow-2xs">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <h4 className="text-sm font-semibold text-slate-800">Saved Holidays</h4>
                  <select
                    value={holidayListFilter}
                    onChange={(e) => setHolidayListFilter(e.target.value as 'all' | 'month')}
                    className="px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-600 focus:outline-none cursor-pointer"
                  >
                    <option value="all">All ({holidays.length})</option>
                    <option value="month">This Month</option>
                  </select>
                </div>

                {(() => {
                  const monthPrefix = `${calendarYear}-${String(calendarMonthIndex + 1).padStart(2, '0')}`;
                  const visibleHolidays =
                    holidayListFilter === 'month'
                      ? holidays.filter((h) => h.date.startsWith(monthPrefix))
                      : holidays;

                  if (visibleHolidays.length === 0) {
                    return (
                      <p className="text-xs text-slate-400 text-center py-8">
                        {holidayListFilter === 'month' ? 'No holidays in this month.' : 'No holidays added yet.'}
                      </p>
                    );
                  }

                  return (
                    <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
                      {visibleHolidays.map((hol) => (
                        <div
                          key={hol.id}
                          onClick={() => handleJumpToDate(hol.date)}
                          className={`p-3 rounded-xl border transition flex items-center justify-between gap-2 cursor-pointer ${
                            hol.date === selectedDate
                              ? 'border-slate-900 bg-slate-50'
                              : 'border-slate-100 bg-white hover:border-slate-200'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="w-1.5 h-1.5 rounded-full bg-rose-500 flex-shrink-0" />
                              <span className="text-xs font-medium text-slate-800 truncate">{hol.name}</span>
                            </div>
                            <span className="text-[11px] text-slate-400 block mt-0.5 pl-3.5">
                              {hol.date} • {hol.type === 'full-day' ? 'All Day' : `${formatTime12h(hol.startTime)} – ${formatTime12h(hol.endTime)}`}
                            </span>
                          </div>

                          <div className="flex items-center space-x-1 flex-shrink-0" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              onClick={() => handleOpenEditHoliday(hol)}
                              className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition cursor-pointer"
                              title="Edit"
                            >
                              <Pencil className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setHolidayToDelete(hol)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-slate-100 rounded-lg transition cursor-pointer"
                              title="Delete"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  );
                })()}
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'overrides' && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl p-4 sm:p-5 border border-[#ECEEF2] shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-xl px-3 py-2">
                <UserCheck className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <select
                  value={overrideDoctorFilter}
                  onChange={(e) => setOverrideDoctorFilter(e.target.value)}
                  className="bg-transparent text-xs font-medium text-slate-800 focus:outline-none cursor-pointer pr-1"
                >
                  <option value="all">All Doctors</option>
                  {doctors.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.full_name}
                    </option>
                  ))}
                </select>
              </div>

              <span className="text-xs text-slate-400">
                {quotaOverrides.length} special {quotaOverrides.length === 1 ? 'limit' : 'limits'}
              </span>
            </div>

            <button
              type="button"
              onClick={() => handleOpenAddOverride()}
              className="inline-flex items-center gap-1.5 bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-medium px-3.5 py-2 rounded-xl transition cursor-pointer shadow-2xs self-start sm:self-auto"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Special Limit</span>
            </button>
          </div>

          {(() => {
            const visibleOverrides =
              overrideDoctorFilter === 'all'
                ? quotaOverrides
                : quotaOverrides.filter((o) => o.doctorId === overrideDoctorFilter);

            if (visibleOverrides.length === 0) {
              return (
                <div className="bg-white rounded-2xl p-10 border border-[#ECEEF2] shadow-2xs text-center">
                  <div className="w-10 h-10 rounded-full border border-slate-200 bg-slate-50 text-slate-400 flex items-center justify-center mx-auto mb-3">
                    <SlidersHorizontal className="w-4 h-4 stroke-[1.75]" />
                  </div>
                  <h5 className="text-sm font-medium text-slate-800">No Special Day Limits</h5>
                  <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
                    Doctors follow their normal daily patient limit on all open days.
                  </p>
                  <button
                    type="button"
                    onClick={() => handleOpenAddOverride()}
                    className="mt-4 px-4 py-2 bg-[#2563EB] text-white rounded-xl text-xs font-medium hover:bg-blue-700 transition cursor-pointer"
                  >
                    Add Special Limit
                  </button>
                </div>
              );
            }

            return (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {visibleOverrides.map((ovr) => {
                  const doc = doctors.find((d) => d.id === ovr.doctorId);
                  const defaultQuota = doc?.daily_quota || 30;
                  const diff = ovr.customQuota - defaultQuota;

                  return (
                    <div
                      key={ovr.id}
                      className="bg-white rounded-2xl p-4 sm:p-5 border border-[#ECEEF2] shadow-2xs hover:border-slate-300 transition flex flex-col justify-between gap-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <span className="text-sm font-semibold text-[#16191E] block truncate">
                            {ovr.doctorName}
                          </span>

                          <div className="text-xs text-slate-600">
                            Max <span className="font-semibold text-slate-900">{ovr.customQuota} patients</span>
                            <span className="text-slate-400">
                              {' '}• Normal {defaultQuota} ({diff >= 0 ? `+${diff}` : diff})
                            </span>
                          </div>

                          {ovr.reason && (
                            <p className="text-[11px] text-slate-500 pt-0.5 leading-relaxed">
                              {ovr.reason}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 bg-slate-50 border border-slate-200/80 px-2.5 py-1 rounded-lg flex-shrink-0">
                          <Calendar className="w-3 h-3 text-slate-400 shrink-0" />
                          <span>{ovr.date}</span>
                        </div>
                      </div>

                      <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => handleOpenEditOverride(ovr)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 transition cursor-pointer"
                        >
                          <Pencil className="w-3 h-3 text-slate-400" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setOverrideToDelete(ovr)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium text-rose-600 bg-white hover:bg-rose-50 border border-slate-200 hover:border-rose-200 transition cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })()}
        </div>
      )}

      <AnimatePresence>
        {isHolidayModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="bg-white rounded-2xl shadow-2xl border border-slate-100 w-full max-w-md overflow-hidden"
            >
              <div className="p-5 border-b border-slate-100 flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <div className="w-8 h-8 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
                    <CalendarCheck className="w-4 h-4 stroke-[2]" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-800">
                      {editingHoliday ? 'Edit Holiday' : 'Add Holiday'}
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      Close the clinic for a full day or specific hours
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsHolidayModalOpen(false)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveHoliday} className="p-5 space-y-3.5">
                {holidayFormError && (
                  <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 font-bold flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 flex-shrink-0" />
                    <span>{holidayFormError}</span>
                  </div>
                )}

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Holiday Date *
                  </label>
                  <input
                    type="date"
                    value={holidayFormDate}
                    onChange={(e) => setHolidayFormDate(e.target.value)}
                    required
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Holiday / Occasion Name *
                  </label>
                  <input
                    type="text"
                    value={holidayFormName}
                    onChange={(e) => setHolidayFormName(e.target.value)}
                    placeholder="e.g. Christmas Day, Clinic Maintenance"
                    required
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Holiday Type *
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setHolidayFormType('full-day')}
                      className={`py-2 px-3 rounded-xl text-xs font-bold border transition cursor-pointer ${
                        holidayFormType === 'full-day'
                          ? 'bg-rose-50 text-rose-700 border-rose-200'
                          : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      Closed All Day
                    </button>
                    <button
                      type="button"
                      onClick={() => setHolidayFormType('partial-day')}
                      className={`py-2 px-3 rounded-xl text-xs font-bold border transition cursor-pointer ${
                        holidayFormType === 'partial-day'
                          ? 'bg-amber-50 text-amber-700 border-amber-200'
                          : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      Closed Part of Day
                    </button>
                  </div>
                </div>

                {holidayFormType === 'partial-day' && (
                  <div className="grid grid-cols-2 gap-2.5 p-3 bg-amber-50/50 border border-amber-200/70 rounded-xl">
                    <div>
                      <label className="block text-[10px] font-bold text-amber-900 uppercase tracking-wider mb-1">
                        Start Closed Time
                      </label>
                      <select
                        value={holidayFormStart}
                        onChange={(e) => setHolidayFormStart(e.target.value)}
                        className="w-full px-2.5 py-1.5 bg-white border border-amber-200 rounded-lg text-xs font-bold text-slate-800 focus:outline-none cursor-pointer"
                      >
                        {getTimeOptions(holidayFormStart).map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-amber-900 uppercase tracking-wider mb-1">
                        End Closed Time
                      </label>
                      <select
                        value={holidayFormEnd}
                        onChange={(e) => setHolidayFormEnd(e.target.value)}
                        className="w-full px-2.5 py-1.5 bg-white border border-amber-200 rounded-lg text-xs font-bold text-slate-800 focus:outline-none cursor-pointer"
                      >
                        {getTimeOptions(holidayFormEnd).map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Notes / Description
                  </label>
                  <textarea
                    rows={2}
                    value={holidayFormDesc}
                    onChange={(e) => setHolidayFormDesc(e.target.value)}
                    placeholder="Optional message displayed for staff & patients..."
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>

                <div className="pt-2 flex items-center justify-end space-x-2">
                  <button
                    type="button"
                    onClick={() => setIsHolidayModalOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 transition cursor-pointer shadow-xs"
                  >
                    {editingHoliday ? 'Update Holiday' : 'Add Holiday'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {isOverrideModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="bg-white rounded-2xl shadow-2xl border border-slate-100 w-full max-w-md overflow-hidden"
            >
              <div className="p-5 border-b border-slate-100 flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                    <SlidersHorizontal className="w-4 h-4 stroke-[2]" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-800">
                      {editingOverride ? 'Edit Special Day Limit' : 'Set Special Day Limit'}
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      Change the patient limit for a doctor on a specific date
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsOverrideModalOpen(false)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveOverride} className="p-5 space-y-3.5">
                {overrideFormError && (
                  <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 font-bold flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 flex-shrink-0" />
                    <span>{overrideFormError}</span>
                  </div>
                )}

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Select Doctor *
                  </label>
                  <select
                    value={overrideFormDoctorId}
                    onChange={(e) => {
                      const docId = e.target.value;
                      setOverrideFormDoctorId(docId);
                      const d = doctors.find((item) => item.id === docId);
                      if (d?.daily_quota) setOverrideFormQuota(d.daily_quota);
                    }}
                    required
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer"
                  >
                    {doctors.map((doc) => (
                      <option key={doc.id} value={doc.id}>
                        {doc.full_name} ({doc.specialization || 'General'} • Standard: {doc.daily_quota || 30} pts)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Override Date *
                  </label>
                  <input
                    type="date"
                    value={overrideFormDate}
                    onChange={(e) => setOverrideFormDate(e.target.value)}
                    required
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Max Patients for This Day (1 – 200) *
                  </label>
                  <div className="flex items-center space-x-3">
                    <div className="flex items-center border border-slate-200 rounded-xl overflow-hidden bg-white shadow-2xs">
                      <button
                        type="button"
                        onClick={() => setOverrideFormQuota((prev) => Math.max(1, prev - 5))}
                        className="px-3.5 py-2 hover:bg-slate-100 font-bold text-slate-600 transition cursor-pointer text-sm select-none"
                      >
                        -
                      </button>
                      <input
                        type="number"
                        min={1}
                        max={200}
                        value={overrideFormQuota}
                        onChange={(e) =>
                          setOverrideFormQuota(
                            Math.min(200, Math.max(1, parseInt(e.target.value, 10) || 1))
                          )
                        }
                        className="w-16 text-center text-xs font-bold py-2 focus:outline-none text-slate-800"
                      />
                      <button
                        type="button"
                        onClick={() => setOverrideFormQuota((prev) => Math.min(200, prev + 5))}
                        className="px-3.5 py-2 hover:bg-slate-100 font-bold text-slate-600 transition cursor-pointer text-sm select-none"
                      >
                        +
                      </button>
                    </div>

                    <span className="text-xs text-slate-500 font-semibold">
                      Up to {overrideFormQuota} patients
                    </span>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Reason / Clinical Note
                  </label>
                  <textarea
                    rows={2}
                    value={overrideFormReason}
                    onChange={(e) => setOverrideFormReason(e.target.value)}
                    placeholder="e.g. Free Diabetic Camp, Half Day Personal Leave, Evening Extra Hour"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>

                <div className="pt-2 flex items-center justify-end space-x-2">
                  <button
                    type="button"
                    onClick={() => setIsOverrideModalOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 transition cursor-pointer shadow-xs"
                  >
                    {editingOverride ? 'Update Override' : 'Save Override'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {holidayToDelete && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-2xl p-5 shadow-2xl border border-slate-100 w-full max-w-sm text-center"
            >
              <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto mb-3">
                <Trash2 className="w-6 h-6 stroke-[1.8]" />
              </div>
              <h4 className="text-sm font-bold text-slate-800">Remove Holiday?</h4>
              <p className="text-xs text-slate-400 mt-1">
                Are you sure you want to remove <span className="font-bold text-slate-700">"{holidayToDelete.name}"</span> on {holidayToDelete.date}? Normal clinic hours will apply on this date.
              </p>
              <div className="mt-4 flex items-center justify-center space-x-2">
                <button
                  type="button"
                  onClick={() => setHolidayToDelete(null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteHoliday(holidayToDelete)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 transition cursor-pointer shadow-xs"
                >
                  Confirm Delete
                </button>
              </div>
            </motion.div>
          </div>
        )}

        {overrideToDelete && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-2xl p-5 shadow-2xl border border-slate-100 w-full max-w-sm text-center"
            >
              <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto mb-3">
                <Trash2 className="w-6 h-6 stroke-[1.8]" />
              </div>
              <h4 className="text-sm font-bold text-slate-800">Remove Special Limit?</h4>
              <p className="text-xs text-slate-400 mt-1">
                Change <span className="font-bold text-slate-700">{overrideToDelete.doctorName}</span> on {overrideToDelete.date} back to their normal daily patient limit?
              </p>
              <div className="mt-4 flex items-center justify-center space-x-2">
                <button
                  type="button"
                  onClick={() => setOverrideToDelete(null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteOverride(overrideToDelete)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 transition cursor-pointer shadow-xs"
                >
                  Confirm Revert
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {activeTab === 'shifts' && (hasUnsavedShifts || isSaving) && (
        <div className="sticky bottom-4 z-40 flex justify-center pointer-events-none">
          <div className="pointer-events-auto bg-white/95 backdrop-blur-md border border-slate-200 shadow-lg rounded-2xl px-4 py-2.5 flex items-center gap-4">
            <span className="text-xs font-medium text-slate-600 whitespace-nowrap">
              Unsaved weekly hours
            </span>
            <button
              type="button"
              onClick={handleSaveShifts}
              disabled={isSaving}
              className="inline-flex items-center gap-1.5 bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-medium px-4 py-1.5 rounded-xl transition cursor-pointer shadow-2xs disabled:opacity-50 whitespace-nowrap"
            >
              <Check className="w-3.5 h-3.5" />
              <span>{isSaving ? 'Saving...' : 'Save Hours'}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default DoctorScheduleHolidayManager;

