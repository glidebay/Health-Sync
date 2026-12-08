'use client';

import React, { useEffect, useState, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { Share2, Copy, Check } from 'lucide-react';
import { supabase } from '@/lib/supabaseClient';
import AdmitOneTicket from '@/components/ui/admit-one-ticket';
import EcgActionLoader from '@/components/loading/EcgActionLoader';

interface TicketData {
  appointmentId: string;
  patientName: string;
  clinicName: string;
  branchName: string;
  doctorName: string;
  dateLabel: string;
  slotTime: string;
  tokenDisplay: string;
}

function TicketPageContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const appointmentId = searchParams?.get('appointmentId') || searchParams?.get('pass') || '';

  const [ticket, setTicket] = useState<TicketData | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [ticketWidth, setTicketWidth] = useState(680);

  useEffect(() => {
    const updateLayout = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const mobile = vw < 640;
      setIsMobile(mobile);
      if (mobile) {
        const maxByWidth = Math.max(240, vw - 32);
        const maxByHeight = Math.max(220, (vh - 170) * (425 / 741));
        setTicketWidth(Math.min(360, maxByWidth, maxByHeight));
      } else {
        setTicketWidth(Math.min(720, Math.max(480, vw - 48)));
      }
    };
    updateLayout();
    window.addEventListener('resize', updateLayout);
    return () => window.removeEventListener('resize', updateLayout);
  }, []);

  useEffect(() => {
    let active = true;
    async function loadTicket() {
      if (!appointmentId) {
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const { data } = await supabase
          .from('appointments')
          .select(
            'id, queue_token_no, scheduled_time, patients(full_name), doctors(full_name), clinic_locations(branch_name, clinic_name)'
          )
          .eq('id', appointmentId)
          .maybeSingle();

        if (!active || !data) {
          setLoading(false);
          return;
        }

        const pt = (data as any).patients;
        const doc = (data as any).doctors;
        const loc = (data as any).clinic_locations;
        const tokenNum = data.queue_token_no || 1;
        const scheduled = data.scheduled_time ? new Date(data.scheduled_time) : null;

        setTicket({
          appointmentId: data.id,
          patientName: pt?.full_name || 'Patient',
          clinicName: loc?.clinic_name || 'HealthSync Clinic',
          branchName: loc?.branch_name || 'Main Branch',
          doctorName: doc?.full_name || 'Consulting Doctor',
          dateLabel: scheduled
            ? scheduled.toLocaleDateString('en-IN', {
                day: '2-digit',
                month: 'short',
                year: 'numeric',
                timeZone: 'Asia/Kolkata',
              })
            : '-',
          slotTime: scheduled
            ? scheduled.toLocaleTimeString('en-US', {
                hour: '2-digit',
                minute: '2-digit',
                hour12: true,
                timeZone: 'Asia/Kolkata',
              })
            : '-',
          tokenDisplay: `P${String(tokenNum).padStart(3, '0')}`,
        });
      } finally {
        if (active) setLoading(false);
      }
    }
    loadTicket();
    return () => {
      active = false;
    };
  }, [appointmentId]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8F9FB] flex items-center justify-center p-6">
        <EcgActionLoader isLoading={true} text="Loading Appointment Token..." />
      </div>
    );
  }

  if (!ticket) {
    return (
      <div className="min-h-screen bg-[#F8F9FB] text-slate-800 flex flex-col items-center justify-center p-6 text-center space-y-4">
        <h1 className="text-lg font-semibold">Appointment Token Not Found</h1>
        <p className="text-xs text-slate-500 max-w-sm">
          Please open this page from your booking confirmation or WhatsApp booking pass.
        </p>
        <button
          type="button"
          onClick={() => router.push('/booking')}
          className="px-4 py-2 rounded-xl bg-[#2563EB] text-white text-xs font-bold cursor-pointer hover:bg-blue-700 transition"
        >
          Go to Online Booking
        </button>
      </div>
    );
  }

  const handleCopy = () => {
    if (typeof window === 'undefined') return;
    navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleShare = () => {
    const tokenUrl = typeof window !== 'undefined' ? window.location.href : '';
    const text =
      `*Appointment Token — ${ticket.clinicName}*\n` +
      `Token: *${ticket.tokenDisplay}*\n` +
      `Patient: ${ticket.patientName}\n` +
      `Doctor: ${ticket.doctorName}\n` +
      `Date & Slot: ${ticket.dateLabel} · ${ticket.slotTime}\n` +
      `Branch: ${ticket.branchName}\n\n` +
      `${tokenUrl}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
  };

  return (
    <div className="min-h-screen bg-[#E2E8F0] flex flex-col items-center justify-center p-4 sm:p-8 gap-6">
      <span className="text-[11px] uppercase tracking-widest text-slate-600 font-semibold">
        Show this token at reception
      </span>

      <div className="drop-shadow-[0_20px_35px_rgba(15,23,42,0.14)] max-w-full flex justify-center">
        <AdmitOneTicket
          name={ticket.patientName}
          presenter={ticket.clinicName}
          event={`${ticket.doctorName} · ${ticket.branchName}`}
          venue={ticket.dateLabel}
          dates={ticket.slotTime}
          stubText={ticket.tokenDisplay}
          watermark={ticket.tokenDisplay}
          width={ticketWidth}
          orientation={isMobile ? 'vertical' : 'horizontal'}
          tilt={false}
        />
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2.5">
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white text-slate-700 border border-slate-200 text-xs font-semibold hover:bg-slate-50 transition cursor-pointer shadow-2xs"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5 text-slate-400" />}
          <span>{copied ? 'Link Copied' : 'Copy Token Link'}</span>
        </button>
        <button
          type="button"
          onClick={handleShare}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 transition cursor-pointer shadow-2xs"
        >
          <Share2 className="w-3.5 h-3.5" />
          <span>Share on WhatsApp</span>
        </button>
      </div>
    </div>
  );
}

export default function TicketClient() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F8F9FB] flex items-center justify-center p-6">
          <EcgActionLoader isLoading={true} text="Loading Appointment Token..." />
        </div>
      }
    >
      <TicketPageContent />
    </Suspense>
  );
}
