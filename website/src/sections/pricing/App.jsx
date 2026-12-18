"use client";
import React from 'react';
import './styles.css';

const plans = [
  {
    name: 'Basic Plan',
    tag: 'Consulting',
    tagline: 'Solo Doctors & Small Consulting Clinics',
    specs: ['1 Branch', 'Up to 2 Doctors', '1 Device / PIN'],
    action: 'Download Windows App',
    href: '/downloads/HealthSync-Setup-0.1.0.exe',
    features: [
      ['Consultation & Digital Rx Print', false],
      ['Walk-in + WhatsApp Booking Bot', false],
      ['Live Queue & Token Management', false],
      ['Last 30 Days Visit Log Retention', false],
      ['Strict Single-Device PIN Lock', true],
    ],
  },
  {
    name: 'Advanced Plan',
    tag: 'Pharmacy ERP',
    tagline: 'Active Clinics with In-House Pharmacy',
    specs: ['Up to 2 Branches', 'Up to 5 Doctors', '3 Devices / PIN'],
    action: 'Choose Advanced · 9400033158',
    href: 'tel:+919400033158',
    features: [
      ['Everything in ', 'Basic Plan'],
      ['Full Pharmacy & Stock Management', false],
      ['FEFO Batches, PO / GRN & Returns', false],
      ['Auto-Deduct Stock on Consultation', false],
      ['1 Year History · ', 'Up to 3 Devices/PIN'],
    ],
  },
  {
    name: 'Pro Plan',
    tag: 'Full Automation',
    tagline: 'Polyclinics, Chains & High-Volume Practices',
    specs: ['Unlimited Branches', 'Unlimited Doctors', 'Multi-Device PIN'],
    action: 'Upgrade to Pro · 9400033158',
    href: 'tel:+919400033158',
    featured: true,
    features: [
      ['Everything in ', 'Advanced Plan'],
      ['WhatsApp Turn Alerts & Auto-Reminders', false],
      ['Full 4-Tab Analytics & Exports', false],
      ['Custom Rx Calibrator & Templates', false],
      ['Active Session Manager & ', 'Unlimited Multi-Device PIN'],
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
  return (
    <main>
      <section className="pricing" aria-labelledby="pricing-title">
        <div className="container">
          <header>
            <span className="eyebrow">3-Tier Clinic Packaging</span>
            <h2 id="pricing-title">Built to scale from solo cabin to multi-branch chain</h2>
            <p className="intro">
              Start with essential consultations, add full FEFO pharmacy control, or unlock unlimited branches and automated WhatsApp alerts with zero reinstall.
            </p>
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
                  {plan.features.map(([text, strongPart]) => (
                    <li key={text + String(strongPart)}>
                      <CheckIcon />
                      <span>
                        {strongPart === true ? (
                          <strong>{text}</strong>
                        ) : typeof strongPart === 'string' ? (
                          <>
                            {text}
                            <strong>{strongPart}</strong>
                          </>
                        ) : (
                          text
                        )}
                      </span>
                    </li>
                  ))}
                </ul>

                <a className={'action ' + (plan.featured ? 'primary' : '')} href={plan.href}>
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
