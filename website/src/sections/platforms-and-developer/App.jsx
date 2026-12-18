"use client";
const portalPath = 'M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2Zm6.93 6h-3.17a15.65 15.65 0 0 0-1.38-3.56A8.03 8.03 0 0 1 18.93 8ZM12 4.04c.83 1.2 1.48 2.53 1.91 3.96h-3.82c.43-1.43 1.08-2.76 1.91-3.96ZM4.26 14C4.1 13.36 4 12.69 4 12s.1-1.36.26-2h3.38a16.4 16.4 0 0 0 0 4Zm.81 2h3.17a15.65 15.65 0 0 0 1.38 3.56A8.03 8.03 0 0 1 5.07 16Zm3.17-8H5.07a8.03 8.03 0 0 1 4.55-3.56A15.65 15.65 0 0 0 8.24 8ZM12 19.96c-.83-1.2-1.48-2.53-1.91-3.96h3.82c-.43 1.43-1.08 2.76-1.91 3.96ZM14.34 14H9.66a14.5 14.5 0 0 1 0-4h4.68a14.5 14.5 0 0 1 0 4Zm.04 5.56A15.65 15.65 0 0 0 15.76 16h3.17a8.03 8.03 0 0 1-4.55 3.56ZM16.36 14a16.4 16.4 0 0 0 0-4h3.38c.16.64.26 1.31.26 2s-.1 1.36-.26 2Z';

function Icon({ type, ...props }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      {type === 'arrow' ? (
        <>
          <path d="M7 7h10v10" />
          <path d="M7 17 17 7" />
        </>
      ) : type === 'shield' ? (
        <>
          <rect x="3" y="11" width="18" height="11" rx="2" />
          <path d="M7 11V7a5 5 0 0 1 10 0v4" />
        </>
      ) : (
        <>
          <rect width="20" height="14" x="2" y="3" rx="2" />
          <path d="M8 21h8M12 17v4" />
        </>
      )}
    </svg>
  );
}

const platforms = [
  {
    name: 'Cloud Web Portal',
    description: 'Chrome, Edge, or Safari. Zero install, real-time cloud sync & HealthSync workspace.',
    href: 'https://healthsync-amber.vercel.app/',
    action: 'Open Web Portal',
    badge: 'Live Now',
    icon: 'portal',
    external: true,
    primary: true,
  },
  {
    name: 'Server-Side PIN Sessions',
    description: 'Basic (1 Device), Advanced (3 Devices), Pro (Unlimited + Active Devices Manager).',
    href: '#pricing',
    action: 'Compare Tiers',
    icon: 'shield',
  },
  {
    name: 'Turnkey Laptop + Printer',
    description: 'Pre-configured workstation, calibrated thermal/A4 Rx printer & Day-1 master data.',
    href: 'tel:+919400033158',
    action: 'Call 9400033158',
    icon: 'bundle',
  },
];

function PlatformCard({ platform: p }) {
  return (
    <article className="card platform-card">
      <div className="card-top">
        <span className="os-icon">
          {p.icon === 'portal' ? (
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor" width={20} height={20}>
              <path d={portalPath} />
            </svg>
          ) : p.icon === 'shield' ? (
            <Icon type="shield" width={20} height={20} />
          ) : (
            <Icon type="monitor" width={20} height={20} />
          )}
        </span>
        {p.badge && <span className="device-label">{p.badge}</span>}
      </div>
      <h3>{p.name}</h3>
      <div className="description">{p.description}</div>
      <a
        className={'download ' + (p.primary ? 'primary' : '')}
        href={p.href}
        target={p.external ? '_blank' : undefined}
        rel={p.external ? 'noopener noreferrer' : undefined}
      >
        {p.action}
        <Icon type="arrow" width={15} height={15} />
      </a>
    </article>
  );
}

export default function App() {
  return (
    <main>
      <section id="platforms" aria-labelledby="platform-heading">
        <div className="container">
          <div className="intro">
            <div className="badge">
              <span><Icon type="shield" /></span>
              One Codebase · Three Tiers
            </div>
            <h2 id="platform-heading">One codebase, server-side PIN locks, zero reinstall</h2>
            <p>
              Controlled by <strong>clinics.plan_tier (&apos;basic&apos; | &apos;advanced&apos; | &apos;pro&apos;)</strong> in <strong>lib/planFeatures.ts</strong> with server-side <strong>clinic_sessions</strong> — scale from 1 terminal to unlimited branches cleanly.
            </p>
          </div>

          <div className="platforms-grid">
            {platforms.map((p) => (
              <PlatformCard key={p.name} platform={p} />
            ))}
          </div>

          <div className="tools-grid">
            <a className="card tool-card chrome" href="https://wa.me/919400033158" target="_blank" rel="noopener noreferrer">
              <span className="card-top">
                <img
                  src="https://assets.21st.dev/42nd/studio/31a82a3c424535fe646a475908f51c478e7e01062214cbb991720685fd9ecf51/assets/chrome.svg"
                  alt=""
                  width="36"
                  height="36"
                />
                <Icon className="arrow" type="arrow" />
              </span>
              <div className="chrome-text">
                <h3>WhatsApp Webhook v15 · Full Automation</h3>
                <span className="tool-description">
                  Booking Stages 0–7, Next-Turn alerts, Reschedule &amp; Delay broadcasts, and 24h/follow-up reminders run across Basic, Advanced &amp; Pro.
                </span>
              </div>
            </a>

            <a className="card tool-card developer" href="#pricing">
              <div className="card-top">
                <h3>Plan Tier Gating &amp; 60s Session Guard</h3>
                <Icon className="arrow" type="arrow" />
              </div>
              <span className="tool-description">
                Live feature checks in planFeatures.ts plus 60s heartbeat_pin_session polling enforce per-PIN device limits server-side.
              </span>
              <code>
                {[
                  "clinics.plan_tier: 'basic' | 'advanced' | 'pro'",
                  "create_pin_session({ p_clinic_id, p_pin_role, p_actor_id })",
                  'heartbeat_pin_session({ p_session_token }) // Basic:1 · Adv:3 · Pro:Unlimited',
                ].map((line) => (
                  <span className="command" key={line}>
                    <span className="prompt">$ </span>
                    {line}
                  </span>
                ))}
              </code>
            </a>
          </div>
        </div>
      </section>
    </main>
  );
}
