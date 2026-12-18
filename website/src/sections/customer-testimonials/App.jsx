"use client";

const clinicRoles = [
  {
    role: 'Clinic Admin',
    scope: 'Multi-Branch · Doctors · 9 Settings',
    description:
      'Switch and isolate branches cleanly, manage doctor quotas and weekly shifts, enforce Basic / Advanced / Pro plan limits, and revoke live terminal sessions from Active PIN Devices.',
    img: '/images/healthsync-logo.png',
    href: 'https://healthsync-amber.vercel.app/',
  },
  {
    role: 'Doctor Workspace',
    scope: '4-Digit PIN · Consultation · Custom Rx',
    description:
      'Unlock the Doctor Queue behind a 4-digit security PIN, review visit history and charts, write structured prescriptions, print calibrated A4 letterhead pads, and auto-lock on idle.',
    img: '/images/doctor-presenter.jpg',
    href: 'https://healthsync-amber.vercel.app/',
  },
  {
    role: 'Assistant & Pharmacy',
    scope: 'WhatsApp Bot · Reschedule · FEFO Stock',
    description:
      'Combine 24/7 WhatsApp self-bookings with walk-in tokens, handle +15m to +60m reschedules with automatic next-patient promotion, and track Shortbook POs, GRNs, and FEFO batches.',
    img: '/images/doctor-presenter-speaking.jpg',
    href: 'https://healthsync-amber.vercel.app/',
  },
];

export default function App() {
  return (
    <main className="page-frame">
      <section id="testimonials" aria-labelledby="testimonials-title">
        <div className="section-inner">
          <div className="intro">
            <h2 id="testimonials-title">Built for every desk in HealthSync</h2>
            <p>
              See how HealthSync connects Clinic Admins, PIN-locked Doctor Cabins, Reception Desks, and FEFO Pharmacy Stock in one unified system.
            </p>
          </div>
          <div className="testimonials-grid">
            {clinicRoles.map((item) => (
              <a
                className="testimonial"
                href={item.href}
                target="_blank"
                rel="noopener noreferrer"
                key={item.role}
              >
                <p className="quote">{item.description}</p>
                <span className="author">
                  <img
                    src={item.img}
                    width="36"
                    height="36"
                    alt=""
                    style={{ objectFit: 'contain', background: '#f8fafc' }}
                  />
                  <span className="author-details">
                    <span className="name">{item.role}</span>
                    <span className="handle">{item.scope}</span>
                  </span>
                </span>
              </a>
            ))}
          </div>
          <div className="more">
            <a href="https://healthsync-amber.vercel.app/" target="_blank" rel="noopener noreferrer">
              Open HealthSync Live Portal
            </a>
          </div>
        </div>
      </section>
    </main>
  );
}
