import type { Metadata } from 'next';
import { Suspense } from 'react';
import { connection } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import TicketClient from '@/components/ticket/TicketClient';

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<{ appointmentId?: string; pass?: string }>;
}): Promise<Metadata> {
  const sp = await searchParams;
  const appointmentId = sp?.appointmentId || sp?.pass || '';

  let title = 'Appointment Token · HealthSync';
  let description = 'Show this appointment token at clinic reception.';

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const supabaseKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

  if (appointmentId && supabaseUrl && supabaseKey) {
    try {
      const supabase = createClient(supabaseUrl, supabaseKey);
      const { data } = await supabase
        .from('appointments')
        .select(
          'queue_token_no, scheduled_time, patients(full_name), doctors(full_name), clinic_locations(branch_name, clinic_name)'
        )
        .eq('id', appointmentId)
        .maybeSingle();

      if (data) {
        const pt = (data as any).patients?.full_name || 'Patient';
        const doc = (data as any).doctors?.full_name || 'Doctor';
        const loc = (data as any).clinic_locations;
        const clinic = loc?.clinic_name || 'HealthSync Clinic';
        const branch = loc?.branch_name || '';
        const token = `P${String(data.queue_token_no || 1).padStart(3, '0')}`;
        const slot = data.scheduled_time
          ? new Date(data.scheduled_time).toLocaleString('en-IN', {
              day: '2-digit',
              month: 'short',
              hour: '2-digit',
              minute: '2-digit',
              hour12: true,
              timeZone: 'Asia/Kolkata',
            })
          : '';

        title = `Token ${token} · ${pt} — ${clinic}`;
        description = `${doc}${branch ? ` (${branch})` : ''}${slot ? ` · ${slot}` : ''}`;
      }
    } catch {
      // Fallback to default metadata
    }
  }

  const ogImageUrl = appointmentId
    ? `/api/ticket-og?appointmentId=${encodeURIComponent(appointmentId)}`
    : '/api/ticket-og';

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      images: [
        {
          url: ogImageUrl,
          width: 1200,
          height: 630,
          alt: title,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [ogImageUrl],
    },
  };
}

async function DynamicMarker() {
  await connection();
  return null;
}

export default function TicketPage() {
  return (
    <>
      <Suspense fallback={null}>
        <DynamicMarker />
      </Suspense>
      <TicketClient />
    </>
  );
}
