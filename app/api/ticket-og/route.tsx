import { ImageResponse } from 'next/og';
import { createClient } from '@supabase/supabase-js';

export const runtime = 'edge';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseKey =
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const appointmentId = searchParams.get('appointmentId') || searchParams.get('pass') || '';

  let patientName = 'PATIENT';
  let clinicName = 'HEALTHSYNC CLINIC';
  let doctorBranch = 'CONSULTATION TOKEN';
  let dateLabel = 'APPOINTMENT';
  let slotTime = 'CONFIRMED';
  let tokenDisplay = 'P001';

  if (appointmentId && supabaseUrl && supabaseKey) {
    try {
      const supabase = createClient(supabaseUrl, supabaseKey);
      const { data } = await supabase
        .from('appointments')
        .select(
          'id, queue_token_no, scheduled_time, patients(full_name), doctors(full_name), clinic_locations(branch_name, clinic_name)'
        )
        .eq('id', appointmentId)
        .maybeSingle();

      if (data) {
        const pt = (data as any).patients;
        const doc = (data as any).doctors;
        const loc = (data as any).clinic_locations;
        const tokenNum = data.queue_token_no || 1;
        const scheduled = data.scheduled_time ? new Date(data.scheduled_time) : null;

        patientName = (pt?.full_name || 'Patient').toUpperCase();
        clinicName = (loc?.clinic_name || 'HealthSync Clinic').toUpperCase();
        doctorBranch = `${doc?.full_name || 'Consulting Doctor'} · ${loc?.branch_name || 'Main Branch'}`.toUpperCase();
        tokenDisplay = `P${String(tokenNum).padStart(3, '0')}`;
        if (scheduled) {
          dateLabel = scheduled
            .toLocaleDateString('en-IN', {
              day: '2-digit',
              month: 'short',
              year: 'numeric',
              timeZone: 'Asia/Kolkata',
            })
            .toUpperCase();
          slotTime = scheduled
            .toLocaleTimeString('en-US', {
              hour: '2-digit',
              minute: '2-digit',
              hour12: true,
              timeZone: 'Asia/Kolkata',
            })
            .toUpperCase();
        }
      }
    } catch {
      // Fallback to default labels if lookup fails
    }
  }

  return new ImageResponse(
    (
      <div
        style={{
          width: '1200px',
          height: '630px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: '#e2e8f0',
          padding: '48px',
          fontFamily: 'sans-serif',
        }}
      >
        <div
          style={{
            width: '1040px',
            height: '510px',
            display: 'flex',
            borderRadius: '32px',
            background: 'linear-gradient(135deg, #eff6ff 0%, #dbeafe 55%, #bfdbfe 100%)',
            border: '2px solid #93c5fd',
            boxShadow: '0 24px 48px rgba(30, 58, 138, 0.14)',
            overflow: 'hidden',
            color: '#1e3a8a',
          }}
        >
          {/* Left Main Section */}
          <div
            style={{
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              padding: '48px 52px',
              borderRight: '4px dashed rgba(30, 58, 138, 0.25)',
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <span style={{ fontSize: '22px', fontWeight: 700, letterSpacing: '0.06em' }}>
                {clinicName}
              </span>
              <span style={{ fontSize: '20px', fontWeight: 600, opacity: 0.85 }}>
                {doctorBranch}
              </span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <span
                style={{
                  fontSize: '64px',
                  fontWeight: 800,
                  lineHeight: 1.05,
                  letterSpacing: '-0.02em',
                }}
              >
                {patientName}
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '14px', fontSize: '24px', fontWeight: 700 }}>
              <span>{dateLabel}</span>
              <span>·</span>
              <span>{slotTime}</span>
            </div>
          </div>

          {/* Right Token Stub */}
          <div
            style={{
              width: '250px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: 'rgba(255, 255, 255, 0.35)',
              padding: '24px',
            }}
          >
            <span
              style={{
                fontSize: '18px',
                fontWeight: 700,
                letterSpacing: '0.14em',
                opacity: 0.65,
                marginBottom: '10px',
              }}
            >
              TOKEN
            </span>
            <span
              style={{
                fontSize: '72px',
                fontWeight: 900,
                letterSpacing: '-0.03em',
                color: '#1e3a8a',
              }}
            >
              {tokenDisplay}
            </span>
          </div>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
    }
  );
}
