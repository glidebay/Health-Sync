"use client";
import React, { useState } from 'react';
import './styles.css';

const plans = [
  {
    name: 'Basic Plan',
    tag: 'Consulting',
    tagline: 'Solo Doctors & Small Consulting Clinics',
    specs: ['1 Branch', 'Up to 2 Doctors', '1 Device / PIN'],
    action: 'Open Web Portal',
    href: 'https://healthsync-amber.vercel.app/',
    external: true,
    features: [
      {
        label: 'Consultation & Digital Rx Print',
        strong: false,
        badge: 'Default Layout',
        detail:
          'Doctor PIN-locked consultation workspace with vitals, clinical notes, and default-layout A4 digital Rx printing (Pharmacy & auto-deduct locked).',
      },
      {
        label: 'Walk-in + WhatsApp Bot & Alerts',
        strong: false,
        badge: 'Stages 0–7 + Alerts',
        detail:
          'Reception walk-in tokens plus WhatsApp self-booking (Stages 0–7), digital /ticket passes, next-turn alerts, delay/reschedule notices, and reminders.',
      },
      {
        label: "Today's KPIs · Default Templates",
        strong: false,
        badge: 'Essential View',
        detail:
          "Track Today's Patients, Waiting Queue, and Completed Consultations with clean default prescription and WhatsApp layouts.",
      },
      {
        label: 'Last 30 Days Visit Log Retention',
        strong: false,
        badge: '30-Day History',
        detail:
          'Search and review completed patient consultations, tokens, and prescriptions across the trailing 30-day window.',
      },
      {
        label: 'Strict Single-Device PIN Lock',
        strong: true,
        badge: '1 Device · Patches',
        detail:
          'Server-tracked via clinic_sessions with 60s heartbeat validation: 1 active terminal per PIN plus ongoing security patches.',
      },
    ],
  },
  {
    name: 'Advanced Plan',
    tag: 'Pharmacy ERP',
    tagline: 'Active Clinics with In-House Pharmacy',
    specs: ['Up to 2 Branches', 'Up to 5 Doctors', '3 Devices / PIN'],
    action: 'Choose Advanced · 9400033158',
    href: 'https://wa.me/919400033158?text=Hi%20HealthSync%20team%2C%20I%20would%20like%20to%20choose%20the%20Advanced%20Plan%20for%20our%20clinic.',
    external: true,
    features: [
      {
        label: 'Everything in ',
        strong: 'Basic Plan',
        badge: '2 Branches · 5 Doctors',
        detail:
          'Includes all Consultation & WhatsApp booking Stages 0–7 across up to 2 isolated clinic branches and 5 doctors.',
      },
      {
        label: 'Full Pharmacy, FEFO & PO / GRN',
        strong: false,
        badge: 'Pharmacy ERP',
        detail:
          'Manage full medicine stock, FEFO batches, Low-Stock Shortbook, Purchase Orders, GRNs, and Expiry Returns.',
      },
      {
        label: 'Auto-Deduct Stock on Consultation',
        strong: false,
        badge: 'Atomic Sync',
        detail:
          'Completing a doctor Rx atomically deducts prescribed quantities from the earliest-expiring FEFO pharmacy batch.',
      },
      {
        label: '2 Branches, 5 Doctors · ',
        strong: '1 Year History',
        badge: 'Multi-Branch',
        detail:
          'Unlocks Multi-Branch & Locations settings (up to 2 clinic branches), up to 5 doctors, and 1-year retention config (Analytics & Custom Rx unlock on Pro).',
      },
      {
        label: 'Up to 3 Simultaneous Devices/PIN',
        strong: true,
        badge: '3 Devices · Updates',
        detail:
          'Connect reception, doctor, and pharmacy terminals simultaneously (up to 3 concurrent logins per PIN) with standard updates.',
      },
    ],
  },
  {
    name: 'Pro Plan',
    tag: 'Full Automation',
    tagline: 'Polyclinics, Chains & High-Volume Practices',
    specs: ['Unlimited Branches', 'Unlimited Doctors', 'Unlimited Devices'],
    action: 'Upgrade to Pro · 9400033158',
    href: 'https://wa.me/919400033158?text=Hi%20HealthSync%20team%2C%20I%20would%20like%20to%20upgrade%20to%20the%20Pro%20Plan%20for%20our%20clinic.',
    external: true,
    featured: true,
    features: [
      {
        label: 'Everything in ',
        strong: 'Advanced Plan',
        badge: 'Unlimited Scale',
        detail:
          "Unlocks unlimited branches, unlimited doctors, and unlimited lifetime visit history on the same codebase via clinics.plan_tier = 'pro'.",
      },
      {
        label: 'Unlimited Lifetime History & Scale',
        strong: false,
        badge: 'No Caps',
        detail:
          'Removes branch, doctor, device, and visit-retention caps while keeping WhatsApp Webhook v15 booking, turn, delay & reminder automation active.',
      },
      {
        label: 'Full 4-Tab Analytics & Exports',
        strong: false,
        badge: '4-Tab BI + CSV',
        detail:
          'Patient Visits, Case Mix & Pharmacy, Queue & Bookings, and Doctors analytics tabs with downloadable CSV audit and stock exports.',
      },
      {
        label: 'Custom Rx Calibrator & Letterhead',
        strong: false,
        badge: 'Custom Rx Print',
        detail:
          'Map X/Y coordinates onto uploaded clinic A4 letterhead pads (transparent overlay or blank A4) plus custom Rx footer text.',
      },
      {
        label: 'Active Session Manager & ',
        strong: 'Unlimited Devices',
        badge: 'Pro Session Control',
        detail:
          'Unlimited concurrent devices per PIN plus the Settings Active Devices panel to inspect logged-in terminals and force-logout any session.',
      },
    ],
  },
];

function CheckIcon() {
  return (
    <span className="chk" aria-hidden="true">
      <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
        <path d="m15.5 6.5-7 7-3.5-3.5" />
      </svg>
    </span>
  );
}

function ChevronIcon({ open }) {
  return (
    <span className={'chev' + (open ? ' open' : '')} aria-hidden="true">
      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="m4.5 6 3.5 3.5L11.5 6" />
      </svg>
    </span>
  );
}

function TierIcon({ idx }) {
  return (
    <span className="tier-icon" aria-hidden="true">
      {idx === 0 ? (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z" />
          <path d="M5 20a7 7 0 0 1 14 0" />
        </svg>
      ) : idx === 1 ? (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9 3h6v4l3 3v9a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-9l3-3V3Z" />
          <path d="M9 14h6M12 11v6" />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <path d="M13 2 3 14h9l-1 8 10-12h-9l1-8Z" />
        </svg>
      )}
    </span>
  );
}

export default function App() {
  const [activeKey, setActiveKey] = useState(null);

  const toggleFeature = (key) => {
    setActiveKey((prev) => (prev === key ? null : key));
  };

  return (
    <main>
      <section id="pricing" className="pricing" aria-labelledby="pricing-title">
        <div className="container">
          <header>
            <span className="eyebrow">Plans for Every Clinic</span>
            <h2 id="pricing-title">Simple plans that grow with your clinic</h2>
            <p className="intro">
              Start on Basic for solo consultations, move to Advanced when you add an in-house pharmacy, or choose Pro for multi-branch chains and automated WhatsApp alerts.
            </p>
            <p className="touch-hint">Tap any feature inside a plan to inspect tier limits</p>
          </header>

          <div className="plans">
            {plans.map((plan, idx) => (
              <article className={'plan tier-' + idx + (plan.featured ? ' pro-plan' : '')} key={plan.name}>
                <div className="card-head">
                  <div className="head-top">
                    <TierIcon idx={idx} />
                    <span className="tier-pill">{plan.tag}</span>
                  </div>
                  <h3>{plan.name}</h3>
                  <p className="description">{plan.tagline}</p>
                </div>

                <div className="spec-strip">
                  {plan.specs.map((spec) => (
                    <span key={spec}>{spec}</span>
                  ))}
                </div>

                <ul className="tier-list">
                  {plan.features.map((feat, fIdx) => {
                    const key = `${idx}-${fIdx}`;
                    const isOpen = activeKey === key;

                    return (
                      <li key={key} className={'feat-item' + (isOpen ? ' is-open' : '')}>
                        <button
                          type="button"
                          className="feat-btn"
                          aria-expanded={isOpen}
                          onClick={() => toggleFeature(key)}
                        >
                          <CheckIcon />
                          <span className="feat-label">
                            {feat.strong === true ? (
                              <strong>{feat.label}</strong>
                            ) : typeof feat.strong === 'string' ? (
                              <>
                                {feat.label}
                                <strong>{feat.strong}</strong>
                              </>
                            ) : (
                              feat.label
                            )}
                          </span>
                          <ChevronIcon open={isOpen} />
                        </button>

                        {isOpen && (
                          <div className="feat-drawer">
                            <span className="feat-badge">{feat.badge}</span>
                            <p>{feat.detail}</p>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>

                <a
                  className={'action ' + (plan.featured ? 'primary' : '')}
                  href={plan.href}
                  target={plan.external ? '_blank' : undefined}
                  rel={plan.external ? 'noopener noreferrer' : undefined}
                >
                  {plan.action}
                </a>
              </article>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}
