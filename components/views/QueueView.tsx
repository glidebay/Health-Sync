'use client';

import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Stethoscope,
  Calendar,
  ChevronLeft,
  ChevronRight,
  ArrowUpRight,
  Clock,
} from 'lucide-react';
import { Patient } from '@/types';
import { DbDoctor } from '@/types/database';
import { NumberedPagination } from '@/components/ui/pagination';
import { formatPatientToken } from '@/lib/utils';
import { fetchPatientAppointmentsFromDb, fetchFollowUpDuePatients, FollowUpDueItem } from '@/lib/supabaseService';
import { supabase } from '@/lib/supabaseClient';
import { EcgActionLoader } from '@/components/loading/EcgActionLoader';
import { useClinic } from '@/context/ClinicContext';
import { RescheduleModal, ReallocateStrategy } from '@/components/reception/RescheduleModal';

interface QueueViewProps {
  queue: Patient[];
  onStartConsultation: (id: string, patient?: Patient) => void;
  onRefresh?: () => Promise<void> | void;
  itemsPerPage?: number;
  locationId?: string;
  clinicId?: string;
  doctorId?: string;
  doctorName?: string;
  isDoctorAdmin?: boolean;
  doctors?: { id: string; full_name: string }[];
  availableDoctors?: DbDoctor[];
  onReschedulePatient?: (params: {
    patientId: string;
    strategy: ReallocateStrategy;
    newSlotTime: string;
    newDate?: string;
    reason: string;
    swapWithPatientId?: string;
    delayMinutes?: number;
    cascadeAll?: boolean;
    setUrgentPriority?: boolean;
    newDoctorId?: string | null;
  }) => Promise<void> | void;
}

function getTodayIST(): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
  } catch {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }
}

function formatDisplayDate(dateStr: string, todayIST: string): string {
  try {
    if (dateStr === todayIST) return 'Today';
    const [y, m, d] = dateStr.split('-').map(Number);
    const date = new Date(y, m - 1, d);
    return date.toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return dateStr;
  }
}

function shiftDate(dateStr: string, days: number): string {
  try {
    const [y, m, d] = dateStr.split('-').map(Number);
    const date = new Date(y, m - 1, d);
    date.setDate(date.getDate() + days);
    return new Intl.DateTimeFormat('en-CA').format(date);
  } catch {
    return dateStr;
  }
}

export function QueueView({
  queue,
  onStartConsultation,
  onRefresh,
  itemsPerPage = 6,
  locationId,
  clinicId,
  doctorId,
  doctorName,
  isDoctorAdmin = false,
  doctors = [],
  availableDoctors = [],
  onReschedulePatient,
}: QueueViewProps) {
  const { config } = useClinic();
  const todayIST = useMemo(() => getTodayIST(), []);
  const [selectedDate, setSelectedDate] = useState<string>(todayIST);
  const [selectedDoctorFilter, setSelectedDoctorFilter] = useState<string>(() => doctorId || 'all');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [dbPatients, setDbPatients] = useState<Patient[] | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [nowTick, setNowTick] = useState<number>(() => Date.now());
  const [rescheduleTarget, setRescheduleTarget] = useState<Patient | null>(null);
  const [followUpsDue, setFollowUpsDue] = useState<FollowUpDueItem[]>([]);

  const lateGraceMins = useMemo(() => {
    const n = Number(config?.late_grace_period_mins);
    return Number.isFinite(n) && n > 0 ? n : 15;
  }, [config?.late_grace_period_mins]);

  useEffect(() => {
    const id = setInterval(() => setNowTick(Date.now()), 30000);
    return () => clearInterval(id);
  }, []);

  // Keep filter synced when logged-in doctor changes; non-admin doctors are strictly locked to their own queue
  useEffect(() => {
    setSelectedDoctorFilter(doctorId || 'all');
  }, [doctorId]);

  const effectiveDoctorId = useMemo(() => {
    if (doctorId) return doctorId;
    if (selectedDoctorFilter && selectedDoctorFilter !== 'all') return selectedDoctorFilter;
    return undefined;
  }, [doctorId, selectedDoctorFilter]);

  useEffect(() => {
    setCurrentPage(1);
  }, [selectedDate, effectiveDoctorId]);

  const loadData = useCallback(
    async (silent: boolean = false) => {
      if (!silent) setIsLoading(true);
      try {
        if (config?.auto_move_unattended && selectedDate === todayIST) {
          try {
            await supabase.rpc('process_late_arrivals_and_unattended', {
              p_location_id: locationId || null,
            });
          } catch { }
        }
        const [fetchedPatients, fetchedFollowUps] = await Promise.all([
          fetchPatientAppointmentsFromDb({
            date: selectedDate,
            status: 'All',
            doctorId: effectiveDoctorId,
            locationId,
            clinicId,
          }),
          fetchFollowUpDuePatients({
            date: selectedDate,
            locationId,
            clinicId,
          }),
        ]);
        setDbPatients(fetchedPatients);
        setFollowUpsDue(fetchedFollowUps);
      } catch (err) {
        console.warn('Error fetching doctor queue for date from DB:', err);
      } finally {
        if (!silent) setIsLoading(false);
      }
    },
    [selectedDate, effectiveDoctorId, locationId, clinicId, config?.auto_move_unattended, todayIST]
  );

  useEffect(() => {
    loadData();

    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    const debouncedLoad = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        loadData(true);
      }, 400);
    };

    // Pure Supabase Realtime WebSocket subscription (zero polling, zero redundant focus egress)
    const channel = supabase
      .channel(`realtime-doctor-queue-${selectedDate}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'appointments' },
        () => {
          debouncedLoad();
        }
      )
      .subscribe();

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      supabase.removeChannel(channel);
    };
  }, [loadData, selectedDate]);

  const rawPatients = useMemo(() => {
    const base = dbPatients !== null ? dbPatients : queue;
    if (!effectiveDoctorId) return base;
    return base.filter((p) => p.doctorId === effectiveDoctorId);
  }, [dbPatients, queue, effectiveDoctorId]);

  const followUpPatientIds = useMemo(() => {
    return new Set(followUpsDue.map((f) => f.patientId).filter(Boolean));
  }, [followUpsDue]);

  const currentPatients = useMemo(() => {
    const parseSlotMinutes = (t?: string): number => {
      if (!t) return Number.MAX_SAFE_INTEGER;
      const m = t.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
      if (!m) return Number.MAX_SAFE_INTEGER;
      let h = parseInt(m[1], 10);
      const mins = parseInt(m[2], 10);
      const period = (m[3] || '').toUpperCase();
      if (period === 'PM' && h < 12) h += 12;
      if (period === 'AM' && h === 12) h = 0;
      return h * 60 + mins;
    };

    const sortRule = String(config?.queue_sort_order || 'Scheduled Time').toLowerCase();

    return rawPatients
      .filter((p) => p.status !== 'Cancelled' && p.status !== 'Completed')
      .slice()
      .sort((a, b) => {
        if (sortRule === 'arrival order' || sortRule === 'arrival_order') {
          const aCreated = a.createdAt ? new Date(a.createdAt).getTime() : Number.MAX_SAFE_INTEGER;
          const bCreated = b.createdAt ? new Date(b.createdAt).getTime() : Number.MAX_SAFE_INTEGER;
          if (aCreated !== bCreated) return aCreated - bCreated;
          return (a.queueTokenNo ?? Number.MAX_SAFE_INTEGER) - (b.queueTokenNo ?? Number.MAX_SAFE_INTEGER);
        }

        const aUrgent = a.priority === 'Urgent' ? 0 : 1;
        const bUrgent = b.priority === 'Urgent' ? 0 : 1;
        if (aUrgent !== bUrgent) return aUrgent - bUrgent;

        const aTok = a.queueTokenNo ?? Number.MAX_SAFE_INTEGER;
        const bTok = b.queueTokenNo ?? Number.MAX_SAFE_INTEGER;
        if (aTok !== bTok) return aTok - bTok;

        const aMins = parseSlotMinutes(a.time);
        const bMins = parseSlotMinutes(b.time);
        return aMins - bMins;
      });
  }, [rawPatients, config?.queue_sort_order]);

  const totalPages = Math.max(1, Math.ceil(currentPatients.length / itemsPerPage));

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const paginatedQueue = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return currentPatients.slice(start, start + itemsPerPage);
  }, [currentPatients, currentPage, itemsPerPage]);

  return (
    <motion.section
      key="doctor-queue-view"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -12 }}
      transition={{ duration: 0.25 }}
      className="space-y-6 pb-12"
    >
      <EcgActionLoader isLoading={isLoading} fullscreen={true} text="Syncing consultation queue..." />

      {/* Editorial Section Header (matches Services01) */}
      <div className="bg-white rounded-2xl border border-[#ECEEF2] p-6 sm:p-8 shadow-2xs">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-5">
          <div>
            <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400 block">
              Live Queue • {currentPatients.length} {currentPatients.length === 1 ? 'Patient' : 'Patients'}
              {effectiveDoctorId && (doctorName || doctors.find((d) => d.id === effectiveDoctorId)?.full_name)
                ? ` • Dr. ${(doctors.find((d) => d.id === effectiveDoctorId)?.full_name || doctorName || '').replace(/^Dr\.\s*/i, '')}`
                : isDoctorAdmin
                  ? ' • All Doctors'
                  : ''}
            </span>
            <h2 className="mt-1.5 text-base sm:text-lg font-semibold text-[#16191E]">
              Doctor Consultation Queue
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {effectiveDoctorId
                ? 'Showing patients booked specifically for your consultation queue.'
                : 'Click any waiting patient or "Consult" to begin their examination.'}
            </p>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto flex-wrap">
            {!doctorId && isDoctorAdmin && doctors.length > 0 && (
              <select
                value={selectedDoctorFilter}
                onChange={(e) => setSelectedDoctorFilter(e.target.value)}
                aria-label="Filter queue by doctor"
                className="h-[38px] px-3 rounded-xl border border-[#ECEEF2] bg-white text-xs font-semibold text-slate-700 shadow-2xs hover:border-slate-300 focus:border-[#2563EB] focus:outline-hidden cursor-pointer"
              >
                <option value="all">All Doctors</option>
                {doctors.map((doc) => (
                  <option key={doc.id} value={doc.id}>
                    {doc.full_name}
                  </option>
                ))}
              </select>
            )}
            <div className="relative flex items-center bg-white rounded-xl border border-[#ECEEF2] p-1 shadow-2xs hover:border-slate-300 transition-all">
              <button
                type="button"
                onClick={() => setSelectedDate(shiftDate(selectedDate, -1))}
                className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-slate-100 text-slate-500 hover:text-slate-800 transition cursor-pointer"
                title="Previous day"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <div className="relative flex items-center gap-2 px-2.5 py-0.5 cursor-pointer">
                <Calendar className="w-3.5 h-3.5 text-slate-600 flex-shrink-0" />
                <span className="text-xs font-semibold text-slate-800 select-none whitespace-nowrap">
                  {formatDisplayDate(selectedDate, todayIST)}
                </span>
                <span className="text-[11px] font-normal text-slate-400 select-none whitespace-nowrap">
                  {selectedDate}
                </span>
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
                  className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                  title="Pick a date"
                />
              </div>

              <button
                type="button"
                onClick={() => setSelectedDate(shiftDate(selectedDate, 1))}
                className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-slate-100 text-slate-500 hover:text-slate-800 transition cursor-pointer"
                title="Next day"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {selectedDate !== todayIST && (
              <button
                type="button"
                onClick={() => setSelectedDate(todayIST)}
                className="text-xs font-semibold px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition cursor-pointer"
              >
                Today
              </button>
            )}
          </div>
        </div>

        {/* Services01-style Divided Queue List */}
        <div className="mt-7">
          {currentPatients.length === 0 ? (
            <div className="border-y border-slate-200/80 py-12 text-center">
              <div className="w-11 h-11 rounded-full border border-slate-200 bg-slate-50 text-slate-500 flex items-center justify-center mx-auto mb-3.5">
                <Stethoscope className="w-5 h-5 stroke-[1.75]" />
              </div>
              <h3 className="text-sm font-medium text-slate-800">
                No patients in queue for {formatDisplayDate(selectedDate, todayIST)}
              </h3>
              <p className="text-xs text-slate-400 mt-1.5 max-w-sm mx-auto">
                Patients registered at the Assistant Desk or booked online via WhatsApp will appear here automatically.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-200/80 border-y border-slate-200/80">
              {paginatedQueue.map((p, index) => {
                const isCompleted = p.status === 'Completed';
                const isInProgress = p.status === 'In Progress';
                const isUrgent = p.priority === 'Urgent';
                const tokenDisplay = formatPatientToken(p);
                const rowNumber = String((currentPage - 1) * itemsPerPage + index + 1).padStart(2, '0');
                const isOnline =
                  (p.visitType || '').toLowerCase().includes('whatsapp') ||
                  (p.visitType || '').toLowerCase().includes('online');

                let lateMinutes = 0;
                if (selectedDate === todayIST && p.status === 'Waiting') {
                  let scheduledMs: number | null = null;
                  if (p.scheduledTime) {
                    const parsed = Date.parse(p.scheduledTime);
                    if (Number.isFinite(parsed)) scheduledMs = parsed;
                  }
                  if (scheduledMs === null && p.time) {
                    const m = p.time.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
                    if (m) {
                      let h = parseInt(m[1], 10);
                      const mins = parseInt(m[2], 10);
                      const period = (m[3] || '').toUpperCase();
                      if (period === 'PM' && h < 12) h += 12;
                      if (period === 'AM' && h === 12) h = 0;
                      const istIso = `${todayIST}T${String(h).padStart(2, '0')}:${String(mins).padStart(2, '0')}:00+05:30`;
                      const parsed = Date.parse(istIso);
                      if (Number.isFinite(parsed)) scheduledMs = parsed;
                    }
                  }
                  if (scheduledMs !== null) {
                    const diffMins = Math.floor((nowTick - scheduledMs) / 60000);
                    if (diffMins >= lateGraceMins) {
                      lateMinutes = diffMins;
                    }
                  }
                }
                const isLate = lateMinutes > 0;

                const assignedDoc =
                  availableDoctors.find((d) => d.id === p.doctorId) ||
                  doctors.find((d) => d.id === p.doctorId);
                const assignedDocLabel = assignedDoc?.full_name || (p as any).doctorName || '';

                const isFollowUp =
                  Boolean(p.patientDbId && followUpPatientIds.has(p.patientDbId)) ||
                  (p.visitType || '').toLowerCase().includes('follow');

                return (
                  <li key={p.id}>
                    <div
                      onClick={() => !isCompleted && onStartConsultation(p.id, p)}
                      className={`group grid grid-cols-1 gap-4 py-5 sm:py-6 transition-colors sm:grid-cols-[2.75rem_1fr_auto] sm:gap-6 lg:grid-cols-[2.75rem_1fr_1.5fr_auto] lg:gap-10 items-start sm:items-center ${isCompleted
                        ? 'opacity-55 cursor-default'
                        : 'cursor-pointer hover:bg-slate-50/70 -mx-6 sm:-mx-8 px-6 sm:px-8'
                        }`}
                    >
                      {/* Index */}
                      <span className="text-xs font-medium text-slate-400 tabular-nums sm:pt-0.5">
                        {rowNumber}
                      </span>

                      {/* Title + Token & Time Subtitle */}
                      <div className="min-w-0 space-y-1.5">
                        <div className="flex items-center gap-2.5 flex-wrap">
                          <h3 className="text-sm sm:text-base font-semibold text-[#16191E] truncate">
                            {p.name}
                          </h3>
                          {isInProgress && (
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                              In Progress
                            </span>
                          )}
                          {isFollowUp && (
                            <span className="inline-flex items-center rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[11px] font-medium text-indigo-700 whitespace-nowrap">
                              Follow-Up
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500">
                          Token {tokenDisplay} • Slot: {p.time}
                          {!effectiveDoctorId && assignedDocLabel && (
                            <span className="font-medium text-slate-700"> • {assignedDocLabel}</span>
                          )}
                        </p>
                      </div>

                      {/* Description + Outline Pill Tags */}
                      <div className="sm:col-start-2 lg:col-start-auto min-w-0 space-y-2.5">
                        <p className="text-xs leading-5 text-slate-500 flex flex-wrap items-center gap-x-2">
                          <span>{p.age} Years, {p.gender}</span>
                          {p.phone && (
                            <>
                              <span className="text-slate-300">•</span>
                              <span>Phone: {p.phone}</span>
                            </>
                          )}
                        </p>
                        <ul
                          aria-label="Queue Metadata"
                          className="flex flex-wrap gap-2"
                        >
                          <li className="rounded-full border border-slate-200 px-3 py-0.5 text-[11px] font-normal text-slate-600 bg-white">
                            {p.status}
                          </li>
                          <li className="rounded-full border border-slate-200 px-3 py-0.5 text-[11px] font-normal text-slate-600 bg-white">
                            {isOnline ? 'Online (WhatsApp)' : 'Walk-in Visit'}
                          </li>
                          {isUrgent && (
                            <li className="rounded-full border border-rose-200 bg-rose-50 px-3 py-0.5 text-[11px] font-medium text-rose-700">
                              Urgent Priority
                            </li>
                          )}
                          {isLate && (
                            <li className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-3 py-0.5 text-[11px] font-medium text-amber-800">
                              <Clock className="size-3" aria-hidden />
                              Late (+{lateMinutes}m)
                            </li>
                          )}
                        </ul>
                      </div>

                      {/* Consult / Reallocate Action Buttons */}
                      <div className="flex items-center justify-end gap-2 sm:col-start-3 sm:row-start-1 lg:col-start-4">
                        {isLate && onReschedulePatient && !isCompleted && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setRescheduleTarget(p);
                            }}
                            className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-medium text-amber-800 transition-colors hover:bg-amber-100 cursor-pointer"
                          >
                            <span>Reallocate</span>
                          </button>
                        )}
                        {!isCompleted ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onStartConsultation(p.id, p);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-[#2563EB] hover:text-white hover:border-[#2563EB] group-hover:bg-[#2563EB] group-hover:text-white group-hover:border-[#2563EB] cursor-pointer"
                          >
                            <span>{isInProgress ? 'Resume Consult' : 'Consult'}</span>
                            <ArrowUpRight className="size-3.5" aria-hidden />
                          </button>
                        ) : (
                          <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-[11px] font-medium text-slate-400">
                            Completed
                          </span>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      <NumberedPagination
        currentPage={currentPage}
        totalPages={totalPages}
        onPageChange={setCurrentPage}
        totalItems={currentPatients.length}
        itemsPerPage={itemsPerPage}
        itemName="patients"
      />

      {onReschedulePatient && (
        <RescheduleModal
          isOpen={Boolean(rescheduleTarget)}
          patient={rescheduleTarget}
          queue={currentPatients}
          availableDoctors={availableDoctors}
          onClose={() => setRescheduleTarget(null)}
          onReschedulePatient={async (params) => {
            await onReschedulePatient(params);
            setRescheduleTarget(null);
            await loadData(true);
            await onRefresh?.();
          }}
        />
      )}
    </motion.section>
  );
}

export default QueueView;
