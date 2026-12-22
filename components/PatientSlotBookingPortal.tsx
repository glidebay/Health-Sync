'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useParams, useSearchParams, usePathname } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  HeartPulse,
  Stethoscope,
  Calendar,
  Clock,
  User,
  Phone,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  Share2,
  MapPin,
  RefreshCw,
  Copy,
  Check,
  Building2,
  ExternalLink,
  Award,
  Sparkles,
  Info,
  CalendarDays,
  ShieldCheck,
  ChevronRight,
  Ticket,
} from 'lucide-react';
import { supabase } from '@/lib/supabaseClient';
import { validateMobileNumber } from '@/lib/phoneValidation';
import { getTodayIST } from '@/lib/utils';
import EcgActionLoader from '@/components/loading/EcgActionLoader';

export interface ResolvedClinic {
  id: string;
  name: string;
  slug: string;
  logo_url?: string | null;
}

export interface ResolvedBranch {
  id: string;
  branch_id?: string;
  branch_name: string;
  branch_code?: string;
  branch_slug?: string;
  booking_url?: string;
  address?: string;
  landmark?: string;
  phone?: string;
  logo_url?: string | null;
  map_link?: string | null;
}

export interface ResolvedDoctor {
  id: string;
  full_name: string;
  specialization: string;
  reg_no?: string;
  daily_quota?: number;
  consultation_fee?: number;
  phone?: string;
  is_admin_doctor?: boolean;
  is_active?: boolean;
}

export interface AvailableSlotItem {
  scheduled_time: string;
  time_str: string;
  duration_mins?: number;
  is_available: boolean;
  is_booked?: boolean;
  is_past?: boolean;
}

export interface BookingConfirmation {
  success: boolean;
  token_display: string;
  appointment_id?: string;
  patient_name: string;
  phone_number: string;
  doctor_name: string;
  clinic_name: string;
  branch_name: string;
  branch_address?: string;
  branch_landmark?: string;
  branch_phone?: string;
  assigned_slot: string;
  scheduled_time?: string;
  booking_url?: string;
  visit_type?: string;
}

interface PatientSlotBookingPortalProps {
  initialClinicSlug?: string;
  initialBranchSlug?: string;
}

export function PatientSlotBookingPortal({
  initialClinicSlug,
  initialBranchSlug,
}: PatientSlotBookingPortalProps = {}) {
  const params = useParams();
  const searchParams = useSearchParams();
  const pathname = usePathname();

  // Extract clinicSlug and branchSlug from params, path or query
  const clinicSlug = useMemo(() => {
    if (initialClinicSlug) return initialClinicSlug;
    if (params?.clinicSlug) return String(params.clinicSlug);
    const qClinic = searchParams.get('clinic') || searchParams.get('clinicSlug');
    if (qClinic) return qClinic;

    // Check pathname parsing: /<clinicSlug>/<branchSlug>/booking or /<clinicSlug>/booking
    if (pathname) {
      const parts = pathname.split('/').filter(Boolean);
      if (parts.length >= 2 && parts[parts.length - 1] === 'booking') {
        return parts[0];
      }
    }
    return '';
  }, [initialClinicSlug, params, searchParams, pathname]);

  const branchSlug = useMemo(() => {
    if (initialBranchSlug) return initialBranchSlug;
    if (params?.branchSlug) return String(params.branchSlug);
    const qBranch = searchParams.get('branch') || searchParams.get('branchSlug') || searchParams.get('code');
    if (qBranch) return qBranch;

    if (pathname) {
      const parts = pathname.split('/').filter(Boolean);
      if (parts.length >= 3 && parts[parts.length - 1] === 'booking') {
        return parts[1];
      }
    }
    return '';
  }, [initialBranchSlug, params, searchParams, pathname]);

  // Expiry check for WhatsApp self-service booking links (?exp=<timestamp_ms>)
  const isLinkExpired = useMemo(() => {
    const hasPass = Boolean(searchParams.get('appointmentId') || searchParams.get('pass'));
    if (hasPass) return false;
    const rawExp = searchParams.get('exp');
    if (!rawExp) return false;
    const expMs = Number(rawExp);
    return Number.isFinite(expMs) && Date.now() > expMs;
  }, [searchParams]);

  // Resolution state
  const [isResolving, setIsResolving] = useState(true);
  const [resolveError, setResolveError] = useState<string | null>(null);
  const [clinic, setClinic] = useState<ResolvedClinic | null>(null);
  const [branch, setBranch] = useState<ResolvedBranch | null>(null);
  const [doctors, setDoctors] = useState<ResolvedDoctor[]>([]);

  // Booking form state
  const [selectedDoctorId, setSelectedDoctorId] = useState<string>('');
  const [selectedDate, setSelectedDate] = useState<string>(getTodayIST());
  const [maxAdvanceDays, setMaxAdvanceDays] = useState<number>(7);
  const [availableSlots, setAvailableSlots] = useState<AvailableSlotItem[]>([]);
  const [selectedSlot, setSelectedSlot] = useState<AvailableSlotItem | null>(null);
  const [isLoadingSlots, setIsLoadingSlots] = useState(false);
  const [slotMeta, setSlotMeta] = useState<{
    dailyQuota?: number;
    bookedCount?: number;
    availableCount?: number;
    isHoliday?: boolean;
  }>({});

  const [patientName, setPatientName] = useState('');
  const [patientPhone, setPatientPhone] = useState('');
  const [patientAge, setPatientAge] = useState('');
  const [patientGender, setPatientGender] = useState<'Male' | 'Female' | 'Other'>('Male');
  const [priority, setPriority] = useState<'Normal' | 'Urgent'>('Normal');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<BookingConfirmation | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  // 1. Resolve clinic, branch and doctors via RPC
  const resolvePortal = useCallback(async () => {
    setIsResolving(true);
    setResolveError(null);

    try {
      let targetClinicSlug = clinicSlug.trim();
      let targetBranchSlug = branchSlug.trim();

      // If no slugs provided, fallback to primary clinic branding
      if (!targetClinicSlug) {
        const { data: brandingData, error: brandingErr } = await supabase.rpc('get_clinic_branding_master');
        if (!brandingErr && brandingData?.primary_location) {
          const loc = brandingData.primary_location;
          targetBranchSlug = loc.branch_slug || loc.id;
          targetClinicSlug = loc.clinic_slug || (loc.booking_url ? loc.booking_url.split('/')[1] : 'aster-prime-clinic');
        } else {
          targetClinicSlug = 'aster-prime-clinic';
          targetBranchSlug = 'edappally-hub';
        }
      }

      const { data, error } = await supabase.rpc('resolve_booking_portal_by_slug', {
        p_clinic_slug: targetClinicSlug,
        p_branch_slug: targetBranchSlug || null,
      });

      if (error || !data || data.success === false) {
        setResolveError(
          data?.message ||
          error?.message ||
          `Unable to resolve booking portal for "${targetClinicSlug}${targetBranchSlug ? '/' + targetBranchSlug : ''}". Please check the link or contact clinic reception.`
        );
        return;
      }

      let resolvedClinic: ResolvedClinic = data.clinic;
      let resolvedBranch: ResolvedBranch = data.branch;

      // Ensure logo_url is hydrated from clinic_locations / clinics even if RPC omits it
      if (!resolvedBranch?.logo_url && resolvedBranch?.id) {
        const { data: locRow } = await supabase
          .from('clinic_locations')
          .select('logo_url')
          .eq('id', resolvedBranch.id)
          .maybeSingle();
        if (locRow?.logo_url) {
          resolvedBranch = { ...resolvedBranch, logo_url: locRow.logo_url };
        }
      }
      if (!resolvedClinic?.logo_url && resolvedClinic?.id) {
        const { data: clinicRow } = await supabase
          .from('clinics')
          .select('logo_url')
          .eq('id', resolvedClinic.id)
          .maybeSingle();
        if (clinicRow?.logo_url) {
          resolvedClinic = { ...resolvedClinic, logo_url: clinicRow.logo_url };
        }
      }

      // Fetch per-branch Advance Booking Limit (max_advance_booking_days::<location_id> -> global -> 7)
      try {
        const branchKey = resolvedBranch?.id ? `max_advance_booking_days::${resolvedBranch.id}` : null;
        const keys = branchKey ? [branchKey, 'max_advance_booking_days'] : ['max_advance_booking_days'];
        const { data: cfgRows } = await supabase
          .from('app_config')
          .select('key, value')
          .in('key', keys);
        const branchRow = branchKey ? cfgRows?.find((r: any) => r.key === branchKey) : null;
        const globalRow = cfgRows?.find((r: any) => r.key === 'max_advance_booking_days');
        const parsedDays = parseInt(String(branchRow?.value ?? globalRow?.value ?? '7'), 10);
        if (Number.isFinite(parsedDays) && parsedDays > 0) {
          setMaxAdvanceDays(Math.min(30, parsedDays));
        }
      } catch {}

      setClinic(resolvedClinic);
      setBranch(resolvedBranch);
      const branchDocs = Array.isArray(data.doctors) ? data.doctors : [];
      setDoctors(branchDocs);
      if (branchDocs.length > 0) {
        setSelectedDoctorId(branchDocs[0].id);
      }

      const passAppointmentId = searchParams?.get('appointmentId') || searchParams?.get('pass');
      if (passAppointmentId) {
        const { data: apptRow } = await supabase
          .from('appointments')
          .select('id, queue_token_no, scheduled_time, visit_type, status, patients(full_name, phone_number, phone), doctors(full_name)')
          .eq('id', passAppointmentId)
          .maybeSingle();

        if (apptRow) {
          const slotTimeLabel = apptRow.scheduled_time
            ? new Date(apptRow.scheduled_time).toLocaleTimeString('en-US', {
              hour: '2-digit',
              minute: '2-digit',
              hour12: true,
              timeZone: 'Asia/Kolkata',
            })
            : '-';
          if (apptRow.scheduled_time) {
            setSelectedDate(
              new Date(apptRow.scheduled_time).toLocaleDateString('en-CA', {
                timeZone: 'Asia/Kolkata',
              })
            );
          }
          const tokenNum = apptRow.queue_token_no || 1;
          const pt = (apptRow as any).patients;
          const doc = (apptRow as any).doctors;
          setConfirmation({
            success: true,
            appointment_id: apptRow.id,
            token_display: `P${String(tokenNum).padStart(3, '0')}`,
            patient_name: pt?.full_name || 'Patient',
            phone_number: pt?.phone_number || pt?.phone || '',
            doctor_name: doc?.full_name || 'Doctor',
            clinic_name: resolvedClinic?.name || 'Clinic',
            branch_name: resolvedBranch?.branch_name || '',
            branch_address: resolvedBranch?.address,
            branch_landmark: resolvedBranch?.landmark,
            branch_phone: resolvedBranch?.phone,
            assigned_slot: slotTimeLabel,
            scheduled_time: apptRow.scheduled_time,
            booking_url: resolvedBranch?.booking_url || pathname || window.location.pathname,
            visit_type: apptRow.visit_type || 'WhatsApp Booking',
          });
        }
      }
    } catch (err: any) {
      console.error('Portal slug resolution failed:', err);
      setResolveError('A network error occurred while resolving clinic details.');
    } finally {
      setIsResolving(false);
    }
  }, [clinicSlug, branchSlug]);

  useEffect(() => {
    resolvePortal();
  }, [resolvePortal]);

  // 2. Fetch available slots when selectedDoctor or selectedDate changes
  const loadAvailableSlots = useCallback(async (doctorId: string, date: string, branchId?: string) => {
    if (!doctorId || !date) return;
    setIsLoadingSlots(true);
    setSubmitError(null);

    try {
      // Load full-day & partial-day closures from app_config (always fresh across devices)
      const { fetchHolidayClosuresForDate, isSlotTimeInPartialBlock } = await import('@/lib/scheduleHolidayService');
      const closure = await fetchHolidayClosuresForDate(date, branchId);
      if (closure.isFullDayHoliday) {
        setAvailableSlots([]);
        setSlotMeta({ isHoliday: true, availableCount: 0, bookedCount: 0 });
        setSelectedSlot(null);
        return;
      }

      // 1. Try get_doctor_available_slots RPC
      const { data: slotRes, error: slotErr } = await supabase.rpc('get_doctor_available_slots', {
        p_doctor_id: doctorId,
        p_date: date,
      });

      if (!slotErr && slotRes && slotRes.slots) {
        const slots: AvailableSlotItem[] = (slotRes.slots || [])
          .filter((s: any) => !isSlotTimeInPartialBlock(s.time_str, closure.partialBlocks))
          .map((s: any) => ({
            scheduled_time: s.scheduled_time,
            time_str: s.time_str,
            duration_mins: s.duration_mins || 15,
            is_available: s.is_available !== false && !s.is_booked && !s.is_past,
            is_booked: Boolean(s.is_booked),
            is_past: Boolean(s.is_past),
          }));
        setAvailableSlots(slots);
        setSlotMeta({
          dailyQuota: slotRes.daily_quota,
          bookedCount: slotRes.booked_count,
          availableCount: slots.filter((s) => s.is_available).length,
          isHoliday: slotRes.is_holiday,
        });
        setSelectedSlot(null);
        return;
      }

      // 2. Fallback to get_branch_open_slots if locationId available
      if (branchId) {
        const { data: branchSlots, error: bErr } = await supabase.rpc('get_branch_open_slots', {
          p_location_id: branchId,
          p_date: date,
          p_doctor_id: doctorId,
        });

        if (!bErr && branchSlots && Array.isArray(branchSlots.slots)) {
          const slots: AvailableSlotItem[] = branchSlots.slots
            .filter((s: any) => !isSlotTimeInPartialBlock(s.time_str, closure.partialBlocks))
            .map((s: any) => ({
              scheduled_time: s.scheduled_time,
              time_str: s.time_str,
              is_available: true,
            }));
          setAvailableSlots(slots);
          setSlotMeta({
            availableCount: slots.length,
          });
          setSelectedSlot(null);
          return;
        }
      }

      setAvailableSlots([]);
    } catch (err) {
      console.warn('Failed to load slots:', err);
      setAvailableSlots([]);
    } finally {
      setIsLoadingSlots(false);
    }
  }, []);

  useEffect(() => {
    if (selectedDoctorId && selectedDate) {
      loadAvailableSlots(selectedDoctorId, selectedDate, branch?.id);
    }
  }, [selectedDoctorId, selectedDate, branch?.id, loadAvailableSlots]);

  const selectedDoctor = useMemo(() => {
    return doctors.find((d) => d.id === selectedDoctorId) || doctors[0] || null;
  }, [doctors, selectedDoctorId]);

  // Group slots by time of day
  const groupedSlots = useMemo(() => {
    const morning: AvailableSlotItem[] = [];
    const afternoon: AvailableSlotItem[] = [];
    const evening: AvailableSlotItem[] = [];

    availableSlots.forEach((slot) => {
      const isPM = slot.time_str.includes('PM');
      const hourPart = parseInt(slot.time_str.split(':')[0], 10);
      if (!isPM || hourPart === 12) {
        if (hourPart === 12) afternoon.push(slot);
        else morning.push(slot);
      } else if (hourPart < 4) {
        afternoon.push(slot);
      } else {
        evening.push(slot);
      }
    });

    return { morning, afternoon, evening };
  }, [availableSlots]);

  // 3. Handle reservation submission
  const handleSubmitBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || !selectedDoctor || !branch) return;

    if (!selectedSlot) {
      setSubmitError('Please pick an available consultation time slot.');
      return;
    }

    const cleanPhone = patientPhone.trim();
    const validation = validateMobileNumber(cleanPhone);
    if (!validation.isValid) {
      setSubmitError(validation.errorMessage || 'Please enter a valid 10-digit mobile number.');
      return;
    }

    if (!patientName.trim()) {
      setSubmitError('Patient full name is mandatory.');
      return;
    }

    setIsSubmitting(true);
    setSubmitError(null);

    try {
      const { data: res, error: rpcErr } = await supabase.rpc('confirm_whatsapp_booking', {
        p_doctor_id: selectedDoctor.id,
        p_patient_name: patientName.trim(),
        p_phone_number: cleanPhone,
        p_scheduled_time: selectedSlot.scheduled_time,
        p_priority: priority || 'Normal',
        p_location_id: branch.id, // Critical: enforces doctor-branch validation and queue isolation
      });

      if (rpcErr || !res || res.success === false) {
        setSubmitError(
          res?.error_message ||
          res?.message ||
          rpcErr?.message ||
          'Unable to reserve slot. It may have just been booked. Please choose another time.'
        );
        loadAvailableSlots(selectedDoctor.id, selectedDate, branch.id);
        return;
      }

      setConfirmation({
        success: true,
        token_display: res.token_display || `P0${res.queue_token_no || 1}`,
        appointment_id: res.appointment_id,
        patient_name: patientName.trim(),
        phone_number: cleanPhone,
        doctor_name: res.doctor_name || selectedDoctor.full_name,
        clinic_name: res.clinic_name || clinic?.name || 'Clinic',
        branch_name: res.branch_name || branch.branch_name,
        branch_address: res.branch_address || branch.address,
        branch_landmark: res.branch_landmark || branch.landmark,
        branch_phone: res.branch_phone || branch.phone,
        assigned_slot: res.assigned_slot || selectedSlot.time_str,
        scheduled_time: res.scheduled_time || selectedSlot.scheduled_time,
        booking_url: res.booking_url || branch.booking_url || pathname || window.location.pathname,
        visit_type: res.visit_type || 'Direct Booking',
      });

      if (typeof window !== 'undefined' && res.appointment_id) {
        const nextUrl = new URL(window.location.href);
        nextUrl.searchParams.set('appointmentId', res.appointment_id);
        window.history.replaceState(null, '', nextUrl.toString());
      }
    } catch (err: any) {
      console.error('Booking failed:', err);
      setSubmitError('An unexpected network error occurred. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCopyBookingUrl = () => {
    const url = confirmation?.booking_url || branch?.booking_url || (typeof window !== 'undefined' ? window.location.href : '');
    const fullUrl = url.startsWith('http') ? url : `${typeof window !== 'undefined' ? window.location.origin : ''}${url}`;
    navigator.clipboard.writeText(fullUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2500);
  };

  const handleShareWhatsApp = () => {
    if (!confirmation) return;
    const tokenLink =
      typeof window !== 'undefined' && confirmation.appointment_id
        ? `${window.location.origin}/ticket?appointmentId=${confirmation.appointment_id}`
        : '';
    const msg =
      `*Appointment Confirmed: ${confirmation.clinic_name}*\n\n` +
      `*Token #:* ${confirmation.token_display}\n` +
      `*Patient:* ${confirmation.patient_name}\n` +
      `*Doctor:* ${confirmation.doctor_name}\n` +
      `*Branch:* ${confirmation.branch_name}\n` +
      (confirmation.branch_address ? `*Address:* ${confirmation.branch_address}\n` : '') +
      (confirmation.branch_phone ? `*Clinic Contact:* ${confirmation.branch_phone}\n` : '') +
      `*Slot Time:* ${confirmation.assigned_slot} (${selectedDate})\n` +
      `*Channel:* ${confirmation.visit_type || 'Direct Booking'}\n\n` +
      `Please report to the reception 10 minutes prior to your allocated slot.` +
      (tokenLink ? `\n\n🎫 *View Token:* ${tokenLink}` : '');

    const waUrl = `https://wa.me/?text=${encodeURIComponent(msg)}`;
    window.open(waUrl, '_blank');
  };

  // Loading screen
  if (isResolving) {
    return (
      <div className="min-h-screen bg-[#F8F9FB] flex flex-col items-center justify-center p-6 text-center">
        <EcgActionLoader isLoading={true} text="Resolving Clinic Branch & Doctors..." />
      </div>
    );
  }

  // Expired Link Card if WhatsApp ?exp=<timestamp_ms> has elapsed (static /booking & ?appointmentId= stay open)
  if (isLinkExpired) {
    return (
      <div className="min-h-screen bg-[#F8F9FB] flex items-center justify-center p-4 sm:p-6 select-none">
        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          className="bg-white rounded-2xl border border-amber-200 p-6 sm:p-8 max-w-md w-full text-center shadow-xl space-y-4"
        >
          <div className="w-14 h-14 rounded-2xl bg-amber-50 border border-amber-100 text-amber-600 flex items-center justify-center mx-auto shadow-2xs">
            <Clock className="w-7 h-7 stroke-[2]" />
          </div>
          <h2 className="text-lg font-bold text-slate-900">Expired Link</h2>
          <p className="text-xs text-slate-500 leading-relaxed">
            This booking link has expired. Reply <span className="font-semibold text-slate-700">Hi</span> on WhatsApp for a fresh booking link.
          </p>
        </motion.div>
      </div>
    );
  }

  // Error Card if clinic or branch resolution failed
  if (resolveError || !clinic || !branch) {
    return (
      <div className="min-h-screen bg-[#F8F9FB] flex items-center justify-center p-4 sm:p-6 select-none">
        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          className="bg-white rounded-2xl border border-rose-200 p-6 sm:p-8 max-w-md w-full text-center shadow-xl space-y-4"
        >
          <div className="w-14 h-14 rounded-2xl bg-rose-50 border border-rose-100 text-rose-600 flex items-center justify-center mx-auto shadow-2xs">
            <AlertTriangle className="w-7 h-7 stroke-[2]" />
          </div>
          <h2 className="text-lg font-bold text-slate-900">Branch Portal Not Found</h2>
          <p className="text-xs text-slate-500 leading-relaxed">
            {resolveError || 'The requested clinic branch could not be verified. Please check the URL path or verify with clinic reception.'}
          </p>
          <div className="pt-2">
            <button
              onClick={() => resolvePortal()}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#2563EB] hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-xs transition cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry Resolution</span>
            </button>
          </div>
        </motion.div>
      </div>
    );
  }

  // Confirmation View
  if (confirmation) {
    return (
      <div className="min-h-screen bg-[#F8F9FB] text-slate-800 py-8 px-4 sm:px-6 flex flex-col justify-center items-center">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          className="max-w-xl w-full bg-white rounded-2xl border border-emerald-200/90 shadow-xl overflow-hidden"
        >
          {/* Header Banner */}
          <div className="bg-gradient-to-r from-emerald-600 to-teal-600 p-6 sm:p-8 text-white text-center relative overflow-hidden">
            <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-white/20 backdrop-blur-md mb-3 border border-white/30 shadow-inner">
              <CheckCircle2 className="w-8 h-8 text-white" />
            </div>
            <h2 className="text-xl sm:text-2xl font-black tracking-tight">Appointment Confirmed!</h2>
            <p className="text-xs sm:text-sm text-emerald-100 font-medium mt-1">
              {confirmation.clinic_name} &bull; {confirmation.branch_name}
            </p>

            <div className="mt-5 inline-block bg-white text-slate-900 rounded-2xl px-6 py-2.5 shadow-lg border border-emerald-100">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">Queue Token Number</span>
              <span className="text-3xl font-black text-emerald-600 tracking-tight font-mono">
                {confirmation.token_display}
              </span>
            </div>
          </div>

          {/* Details Body */}
          <div className="p-6 sm:p-8 space-y-5">
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="bg-slate-50 border border-slate-100 rounded-xl p-3">
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Consulting Doctor</span>
                <span className="font-bold text-slate-800 mt-0.5 block">{confirmation.doctor_name}</span>
              </div>
              <div className="bg-slate-50 border border-slate-100 rounded-xl p-3">
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Allocated Time Slot</span>
                <span className="font-bold text-[#2563EB] mt-0.5 block">{confirmation.assigned_slot}</span>
              </div>
            </div>

            <div className="bg-slate-50/80 border border-slate-100 rounded-2xl p-4 space-y-2 text-xs">
              <div className="flex items-start gap-2 text-slate-600">
                <Building2 className="w-4 h-4 text-[#2563EB] flex-shrink-0 mt-0.5" />
                <div>
                  <strong className="text-slate-800 block">{confirmation.branch_name}</strong>
                  {confirmation.branch_address && <p className="text-[11px] text-slate-500 mt-0.5">{confirmation.branch_address}</p>}
                  {confirmation.branch_landmark && (
                    <p className="text-[11px] text-slate-400 ">Landmark: {confirmation.branch_landmark}</p>
                  )}
                </div>
              </div>

              {confirmation.branch_phone && (
                <div className="flex items-center gap-2 text-slate-600 pt-1 border-t border-slate-200/60">
                  <Phone className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
                  <span className="text-xs font-semibold text-slate-700">{confirmation.branch_phone}</span>
                </div>
              )}
            </div>

            {/* Action Buttons */}
            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              {confirmation.appointment_id && (
                <a
                  href={`/ticket?appointmentId=${confirmation.appointment_id}`}
                  className="flex-1 py-3 px-4 bg-[#2563EB] hover:bg-blue-700 text-white font-bold rounded-xl text-xs shadow-xs transition flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Ticket className="w-4 h-4" />
                  <span>View Token</span>
                </a>
              )}

              <button
                type="button"
                onClick={handleShareWhatsApp}
                className="flex-1 py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs shadow-xs transition flex items-center justify-center gap-2 cursor-pointer"
              >
                <Share2 className="w-4 h-4" />
                <span>Share via WhatsApp</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setConfirmation(null);
                  setSelectedSlot(null);
                  setPatientName('');
                  setPatientPhone('');
                  if (typeof window !== 'undefined') {
                    const cleanUrl = new URL(window.location.href);
                    cleanUrl.searchParams.delete('appointmentId');
                    cleanUrl.searchParams.delete('pass');
                    window.history.replaceState(null, '', cleanUrl.toString());
                  }
                }}
                className="py-3 px-5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs transition cursor-pointer"
              >
                Book Another Slot
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    );
  }

  // Active Booking Form View
  const portalLogoUrl = branch?.logo_url || clinic?.logo_url || '';

  return (
    <div className="min-h-screen bg-[#F8F9FB] text-slate-800 py-6 sm:py-10 px-4 sm:px-6 flex flex-col justify-between">
      <div className="max-w-3xl mx-auto w-full space-y-5">
        {/* Editorial Branch Isolated Header Card */}
        <div className="bg-white rounded-2xl border border-[#ECEEF2] p-6 sm:p-7 shadow-2xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-100">
            <div className="flex items-center gap-3.5 min-w-0">
              {portalLogoUrl ? (
                <div className="w-12 h-12 rounded-2xl border border-[#ECEEF2] bg-white overflow-hidden flex items-center justify-center p-1 flex-shrink-0 shadow-2xs">
                  <img
                    src={portalLogoUrl}
                    alt={branch.branch_name || clinic.name}
                    className="w-full h-full object-contain"
                  />
                </div>
              ) : (
                <div className="w-12 h-12 rounded-full border border-blue-100 bg-white p-1.5 flex items-center justify-center flex-shrink-0 overflow-hidden">
                  <img src="/images/healthsync-logo.png" alt="HealthSync Logo" className="w-full h-full object-contain" />
                </div>
              )}

              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                    Online Booking • {branch.branch_code || 'Direct Portal'}
                  </span>
                </div>
                <h1 className="text-base sm:text-lg font-semibold text-[#16191E] truncate mt-0.5">
                  {clinic.name}
                </h1>
                <p className="text-xs text-slate-500 truncate mt-0.5">
                  {branch.branch_name}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 self-start sm:self-auto flex-shrink-0">
              <span className="text-[11px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200/70 px-3 py-1 rounded-full inline-flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Branch Isolated
              </span>
            </div>
          </div>

          {/* Branch Physical Details Bar */}
          <div className="pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs text-slate-500">
            <div className="flex items-start gap-2 min-w-0">
              <MapPin className="w-4 h-4 text-[#2563EB] flex-shrink-0 mt-0.5" />
              <div className="min-w-0 truncate">
                <span className="font-medium text-slate-800">{branch.branch_name}</span>
                {branch.address && <span className="text-slate-400 ml-1.5 truncate">({branch.address})</span>}
                {branch.landmark && (
                  <span className="text-slate-400 block text-[11px] ">Near {branch.landmark}</span>
                )}
              </div>
            </div>

            {branch.phone && (
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-slate-200 bg-slate-50/70 text-slate-700 font-medium flex-shrink-0">
                <Phone className="w-3 h-3 text-emerald-600" />
                <span>{branch.phone}</span>
              </div>
            )}
          </div>
        </div>

        {/* Booking Form Sections */}
        <form onSubmit={handleSubmitBooking} className="space-y-5">
          {submitError && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700 flex items-center gap-2.5"
            >
              <AlertTriangle className="w-4 h-4 flex-shrink-0" />
              <span>{submitError}</span>
            </motion.div>
          )}

          {/* 01. Select Consulting Doctor */}
          <div className="bg-white rounded-2xl border border-[#ECEEF2] p-5 sm:p-6 shadow-2xs space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400 block">
                  01 • Attending Physician
                </span>
                <h2 className="text-sm sm:text-base font-semibold text-[#16191E] mt-0.5">
                  Select Doctor ({doctors.length} at this branch)
                </h2>
              </div>
            </div>

            {doctors.length === 0 ? (
              <div className="p-5 rounded-xl bg-slate-50 border border-slate-200/80 text-center text-xs text-slate-400">
                No doctors currently allocated to this branch.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {doctors.map((doc) => {
                  const isSelected = selectedDoctorId === doc.id;
                  return (
                    <div
                      key={doc.id}
                      onClick={() => setSelectedDoctorId(doc.id)}
                      className={`p-4 rounded-2xl border transition cursor-pointer flex items-start gap-3 select-none ${isSelected
                        ? 'bg-blue-50/70 border-[#2563EB] ring-1 ring-blue-500/20'
                        : 'bg-white border-[#ECEEF2] hover:border-slate-300 hover:bg-slate-50/60'
                        }`}
                    >
                      <div
                        className={`w-10 h-10 rounded-full flex items-center justify-center font-medium text-xs flex-shrink-0 ${isSelected
                          ? 'bg-[#2563EB] text-white'
                          : 'bg-blue-50 text-[#2563EB] border border-blue-100'
                          }`}
                      >
                        {doc.full_name.replace(/^dr\.?\s+/i, '').charAt(0) || 'D'}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1.5">
                          <h4 className="text-xs sm:text-sm font-semibold text-[#16191E] truncate">
                            {doc.full_name}
                          </h4>
                          {doc.is_admin_doctor && (
                            <span className="text-[10px] font-medium px-2 py-0.5 bg-amber-50 text-amber-800 border border-amber-200/70 rounded-full">
                              Lead
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#2563EB] font-medium truncate mt-0.5">
                          {doc.specialization}
                        </p>
                        <div className="flex items-center gap-2 text-[11px] text-slate-400 mt-1.5">
                          <span>Reg: {doc.reg_no || 'Verified'}</span>
                          {doc.daily_quota && <span>&bull; Cap: {doc.daily_quota}/day</span>}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* 02 & 03. Date & Slot Availability Picker */}
          <div className="bg-white rounded-2xl border border-[#ECEEF2] p-5 sm:p-6 shadow-2xs space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
              <div>
                <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400 block">
                  02 • Date &amp; Time Slot
                </span>
                <h2 className="text-sm sm:text-base font-semibold text-[#16191E] mt-0.5">
                  Choose Consultation Slot
                </h2>
              </div>

              <div className="flex items-center gap-2.5 flex-wrap">
                {(() => {
                  const minDate = getTodayIST();
                  const maxDateObj = new Date(`${minDate}T12:00:00+05:30`);
                  maxDateObj.setDate(maxDateObj.getDate() + Math.max(0, maxAdvanceDays - 1));
                  const maxDate = maxDateObj.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
                  return (
                    <input
                      type="date"
                      required
                      min={minDate}
                      max={maxDate}
                      value={selectedDate}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (!val) return;
                        if (val < minDate) setSelectedDate(minDate);
                        else if (val > maxDate) setSelectedDate(maxDate);
                        else setSelectedDate(val);
                      }}
                      className="px-3.5 py-2 text-xs font-medium border border-slate-200 rounded-xl bg-white focus:border-[#2563EB] focus:outline-hidden"
                    />
                  );
                })()}
                <span className="text-[11px] font-medium text-slate-500">
                  Next {maxAdvanceDays} {maxAdvanceDays === 1 ? 'day' : 'days'}
                </span>
                {slotMeta.availableCount !== undefined && (
                  <span className="text-[11px] font-medium text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-full border border-emerald-200/70">
                    {slotMeta.availableCount} Open Slots
                  </span>
                )}
              </div>
            </div>

            {isLoadingSlots ? (
              <div className="py-8 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
                <RefreshCw className="w-4 h-4 animate-spin text-[#2563EB]" />
                <span>Synchronizing live slot availability...</span>
              </div>
            ) : availableSlots.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-400 bg-slate-50 border border-slate-200 rounded-2xl">
                No consultation slots open for the selected date. Please pick another date or doctor.
              </div>
            ) : (
              <div className="space-y-4">
                {groupedSlots.morning.length > 0 && (
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-2">
                      Morning (9:00 AM – 12:00 PM)
                    </span>
                    <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                      {groupedSlots.morning.map((slot) => {
                        const isSelected = selectedSlot?.scheduled_time === slot.scheduled_time;
                        return (
                          <button
                            key={slot.scheduled_time}
                            type="button"
                            disabled={!slot.is_available}
                            onClick={() => setSelectedSlot(slot)}
                            className={`py-2 px-2.5 rounded-xl text-xs font-bold transition text-center border cursor-pointer select-none ${isSelected
                              ? 'bg-[#2563EB] text-white border-blue-600 shadow-sm ring-2 ring-blue-500/20'
                              : slot.is_available
                                ? 'bg-white text-slate-800 border-slate-200 hover:border-blue-300 hover:bg-blue-50/40'
                                : 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed opacity-50'
                              }`}
                          >
                            {slot.time_str}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {groupedSlots.afternoon.length > 0 && (
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-2">
                      Afternoon (12:00 PM – 4:00 PM)
                    </span>
                    <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                      {groupedSlots.afternoon.map((slot) => {
                        const isSelected = selectedSlot?.scheduled_time === slot.scheduled_time;
                        return (
                          <button
                            key={slot.scheduled_time}
                            type="button"
                            disabled={!slot.is_available}
                            onClick={() => setSelectedSlot(slot)}
                            className={`py-2 px-2.5 rounded-xl text-xs font-bold transition text-center border cursor-pointer select-none ${isSelected
                              ? 'bg-[#2563EB] text-white border-blue-600 shadow-sm ring-2 ring-blue-500/20'
                              : slot.is_available
                                ? 'bg-white text-slate-800 border-slate-200 hover:border-blue-300 hover:bg-blue-50/40'
                                : 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed opacity-50'
                              }`}
                          >
                            {slot.time_str}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {groupedSlots.evening.length > 0 && (
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-2">
                      Evening (4:00 PM – 8:00 PM)
                    </span>
                    <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                      {groupedSlots.evening.map((slot) => {
                        const isSelected = selectedSlot?.scheduled_time === slot.scheduled_time;
                        return (
                          <button
                            key={slot.scheduled_time}
                            type="button"
                            disabled={!slot.is_available}
                            onClick={() => setSelectedSlot(slot)}
                            className={`py-2 px-2.5 rounded-xl text-xs font-bold transition text-center border cursor-pointer select-none ${isSelected
                              ? 'bg-[#2563EB] text-white border-blue-600 shadow-sm ring-2 ring-blue-500/20'
                              : slot.is_available
                                ? 'bg-white text-slate-800 border-slate-200 hover:border-blue-300 hover:bg-blue-50/40'
                                : 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed opacity-50'
                              }`}
                          >
                            {slot.time_str}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 03. Patient Contact Details */}
          <div className="bg-white rounded-2xl border border-[#ECEEF2] p-5 sm:p-6 shadow-2xs space-y-4">
            <div>
              <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400 block">
                03 • Patient Information
              </span>
              <h2 className="text-sm sm:text-base font-semibold text-[#16191E] mt-0.5">
                Enter Patient Details
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Rahul Sharma"
                  value={patientName}
                  onChange={(e) => setPatientName(e.target.value)}
                  className="w-full px-4 py-2.5 text-xs border border-slate-200 rounded-xl focus:border-[#2563EB] focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Mobile Number (10 digits) *
                </label>
                <input
                  type="tel"
                  required
                  placeholder="e.g. 9847123456"
                  value={patientPhone}
                  onChange={(e) => setPatientPhone(e.target.value)}
                  className="w-full px-4 py-2.5 text-xs border border-slate-200 rounded-xl focus:border-[#2563EB] focus:outline-hidden"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Age</label>
                <input
                  type="number"
                  min={1}
                  max={120}
                  placeholder="e.g. 32"
                  value={patientAge}
                  onChange={(e) => setPatientAge(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:border-[#2563EB] focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Gender</label>
                <select
                  value={patientGender}
                  onChange={(e) => setPatientGender(e.target.value as any)}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white focus:border-[#2563EB] focus:outline-hidden"
                >
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Priority</label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as any)}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white focus:border-[#2563EB] focus:outline-hidden"
                >
                  <option value="Normal">Normal</option>
                  <option value="Urgent">Urgent / Emergency</option>
                </select>
              </div>
            </div>

            {/* Submit Reservation Button */}
            <div className="pt-4 border-t border-slate-100">
              <button
                type="submit"
                disabled={isSubmitting || !selectedSlot}
                className="w-full py-3 px-6 rounded-full bg-[#2563EB] hover:bg-blue-700 text-white font-medium text-xs sm:text-sm shadow-2xs transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              >
                {isSubmitting ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Reserving Slot &amp; Generating Pass...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>
                      Confirm Booking &bull; {selectedSlot ? selectedSlot.time_str : 'Select Time Slot'}
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>
        </form>

        {/* Footer info */}
        <div className="mt-6 text-center text-xs text-slate-400">
          <span>&copy; {new Date().getFullYear()} GlideBay HealthSync &bull; Multi-Clinic Branch Portal</span>
        </div>
      </div>
    </div>
  );
}

export default PatientSlotBookingPortal;
