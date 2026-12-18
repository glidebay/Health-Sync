"use client";
import React, { useEffect, useRef, useState } from 'react';

const paths = {
  chart: 'M3 3v18h18 M7 14l4-4 4 3 5-6',
  shield: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z',
  activity: 'M22 12h-4l-3 9L9 3l-3 9H2',
  layers: 'm12 2 10 5-10 5L2 7l10-5z M2 12l10 5 10-5 M2 17l10 5 10-5',
  pill: 'm10.5 20.5 8.5-8.5a4.95 4.95 0 1 0-7-7l-8.5 8.5a4.95 4.95 0 1 0 7 7z M8.5 8.5l7 7',
  arrow: 'M7 7h10v10 M7 17 17 7',
};

function Icon({ name }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={paths[name] || paths.chart} />
    </svg>
  );
}

const features = [
  ['shield', 'Role-Scoped Access.', 'Visible to Admin (multi-branch) and Doctors (resolve_doctor_access_scope); unlocked on Pro Plan.'],
  ['activity', '4 Live KPI Cards.', 'Track Today\'s Visits, Avg Consultation (1.2 min vs <15m target), WhatsApp Rate (70.7%), and Yearly Footfall.'],
  ['layers', '4 Analytical Tabs.', 'Explore Overview Trends, Doctor Performance, Patient Insights (+128.6% MoM), and Peak Arrival Hours.'],
  ['pill', 'Pharmacy Leaderboard.', 'Rank top medicines via get_branch_pharmacy_stocks, spot low-stock items, and view branch valuation.'],
];

const TABS = [
  {
    id: 'overview',
    label: 'Overview & Trends',
    cmd: 'rpc("get_full_analytics_dashboard", { range: "30d" })',
    sub: '92 Visits (27 Walk-in · 65 WhatsApp) · 70.7% WhatsApp Rate',
    summary: '12-Month Walk-In vs. WhatsApp Series synced live. Case mix: 63 New Patients, 1.2 min avg consult.',
    kpis: [
      { k: 'TOTAL VISITS', v: '92', note: '27 Walk-in · 65 WA' },
      { k: 'AVG CONSULT', v: '1.2 min', note: 'Target < 15 min' },
      { k: 'WHATSAPP RATE', v: '70.7%', note: '65 of 92 visits' },
    ],
    bars: [12, 18, 22, 28, 49, 64],
    barLabels: ['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
    cardUrl: 'clms/analytics · Overview',
    cardTitle: 'Channel Trends & Case Mix',
    cardDesc: '65 WhatsApp vs. 27 Walk-in visits across 4 branches · +128.6% MoM growth.',
    rows: [
      ['Aster Clinic - Aluva', '86 visits', '73.3% WA'],
      ['Aster Clinic - Edappally', '6 visits', '33.3% WA'],
    ],
  },
  {
    id: 'doctors',
    label: 'Doctor Performance',
    cmd: 'resolve_doctor_access_scope({ role: "admin|doctor" })',
    sub: 'Assistant (1004) gated · Per-doctor quota & duration active',
    summary: 'Measures completed consultations, mean consultation_duration_mins (1.2 min), and daily quota utilization.',
    kpis: [
      { k: 'AVG DURATION', v: '1.2 min', note: '5 completed visits' },
      { k: 'QUOTA USED', v: '78%', note: 'Cabin 01 · Active' },
      { k: 'ROLE SCOPE', v: 'Pro Plan', note: 'Admin & Doctor' },
    ],
    bars: [42, 68, 55, 86, 74, 92],
    barLabels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    cardUrl: 'clms/analytics · Doctors',
    cardTitle: 'Dr. Neha Elizabeth · Performance',
    cardDesc: 'Completed consultations, avg duration (1.2 min), and branch quota utilization.',
    rows: [
      ['Dr. Neha Elizabeth', '86 visits', '1.2 min avg'],
      ['Dr. Harish Kumar', '6 visits', 'PIN Locked'],
    ],
  },
  {
    id: 'patients',
    label: 'Patient Insights',
    cmd: 'query("appointments, patients").groupBy("hour, month")',
    sub: '63 New Patients · Peak Arrival: 5 PM (15 pts)',
    summary: 'Tracks new vs. returning patients, cancellation/no-show trends, and hourly IST arrival demand.',
    kpis: [
      { k: 'NEW PATIENTS', v: '63', note: 'First-time in period' },
      { k: 'PEAK HOUR', v: '5 PM', note: '15 patients / hr' },
      { k: 'MOM GROWTH', v: '+128.6%', note: 'Nov 28 → Dec 64' },
    ],
    bars: [5, 14, 13, 12, 6, 15],
    barLabels: ['10A', '11A', '12P', '2P', '3P', '5P'],
    cardUrl: 'clms/analytics · Insights',
    cardTitle: 'Busiest Hours & Intake Growth',
    cardDesc: 'Peak arrival at 5 PM (15 pts) and 11 AM (14 pts) · 94 total consultation records.',
    rows: [
      ['Dec 2026 Intake', '64 visits', '+128.6% MoM'],
      ['Nov 2026 Intake', '28 visits', '16 WhatsApp'],
    ],
  },
  {
    id: 'pharmacy',
    label: 'Pharmacy Leaderboard',
    cmd: 'rpc("get_branch_pharmacy_stocks", { branch_id })',
    sub: 'pharmacy_leaderboard · Low-stock & currency valuation live',
    summary: 'Ranks top medicines by available branch stock, flags low/out-of-stock SKUs, and totals branch inventory value.',
    kpis: [
      { k: 'TOP SKU STOCK', v: '142', note: 'Dolo 650mg · B-2026' },
      { k: 'LOW STOCK', v: '2 SKUs', note: 'Auto Shortbook' },
      { k: 'VALUATION', v: '₹1.84L', note: 'Branch Currency' },
    ],
    bars: [92, 74, 58, 44, 24, 14],
    barLabels: ['Dolo', 'Eco', 'Pan', 'Aug', 'Cet', 'Azi'],
    cardUrl: 'clms/analytics · Pharmacy',
    cardTitle: 'Branch Stock Leaderboard',
    cardDesc: 'Available FEFO stock, low-stock alerts, and real-time branch valuation.',
    rows: [
      ['Dolo 650mg (B-2026)', '142 units', 'In Stock'],
      ['Azithral 500 (A-091)', '8 units', 'Low Stock'],
    ],
  },
];

function Dots() {
  return (
    <span className="dots">
      <i />
      <i />
      <i />
    </span>
  );
}

function Status({ done }) {
  return done ? (
    <svg className="status" viewBox="0 0 16 16">
      <circle cx="8" cy="8" r="7" fill="#22c55e" />
      <path d="m4.8 8.3 2.1 2.1 4.3-4.6" fill="none" stroke="#0e0f11" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ) : (
    <svg className="status spin" viewBox="0 0 16 16">
      <circle cx="8" cy="8" r="6" fill="none" stroke="rgba(255,255,255,.18)" strokeWidth="2" />
      <path d="M8 2a6 6 0 0 1 6 6" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function AnalyticsPreviewCard({ tab }) {
  const maxBar = Math.max(...tab.bars, 1);
  return (
    <div className="invoice hs-analytics-mini">
      <div className="invoice-bar">
        <Dots />
        <span>healthsync.app/analytics/{tab.id}</span>
      </div>
      <div className="hs-mini-body">
        <div className="hs-mini-head">
          <div>
            <small>ASTER PRIME CLINIC · PRO PLAN</small>
            <h4>{tab.label}</h4>
          </div>
          <span className="hs-mini-pill">Live RPC</span>
        </div>
        <div className="hs-mini-kpis">
          {tab.kpis.map((item) => (
            <div key={item.k} className="hs-mini-kpi">
              <small>{item.k}</small>
              <strong>{item.v}</strong>
              <span>{item.note}</span>
            </div>
          ))}
        </div>
        <div className="hs-mini-chart">
          {tab.bars.map((val, idx) => (
            <div key={tab.barLabels[idx]} className="hs-mini-col">
              <div className="hs-mini-bar-wrap">
                <i style={{ height: `${Math.max(12, Math.round((val / maxBar) * 100))}%` }} />
              </div>
              <span>{tab.barLabels[idx]}</span>
            </div>
          ))}
        </div>
        <div className="hs-mini-rows">
          {tab.rows.map(([left, mid, right]) => (
            <div key={left} className="hs-mini-row">
              <span>{left}</span>
              <b>{mid}</b>
              <em>{right}</em>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function Terminal() {
  const ref = useRef(null);
  const [scale, setScale] = useState(1);
  const [visible, setVisible] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const [autoPlay, setAutoPlay] = useState(true);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const resize = new ResizeObserver(() => setScale(el.clientWidth / (innerWidth < 640 ? 620 : 1040)));
    resize.observe(el);
    const observer = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { rootMargin: '-10% 0px -10% 0px' });
    observer.observe(el);
    return () => {
      resize.disconnect();
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    if (!visible || !autoPlay) return;
    const id = setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % TABS.length);
    }, 4500);
    return () => clearInterval(id);
  }, [visible, autoPlay]);

  const handleSelect = (idx) => {
    setActiveIdx(idx);
    setAutoPlay(true);
  };

  const tab = TABS[activeIdx];

  return (
    <div className="terminal-shell" ref={ref}>
      <div className="terminal" style={{ transform: `scale(${scale})` }}>
        <div className="terminal-bar">
          <Dots />
          <div className="hs-term-tabs" role="tablist" aria-label="Analytics Tabs">
            {TABS.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={activeIdx === idx}
                className={activeIdx === idx ? 'active' : ''}
                onClick={() => handleSelect(idx)}
              >
                {item.label}
              </button>
            ))}
          </div>
          <span className="hs-term-status">
            <i />
            Pro Plan · Live
          </span>
        </div>

        <div className="terminal-content" key={tab.id}>
          <div className="prompt">
            <span>›</span>
            <span>HealthSync CLMS Analytics · {tab.label}</span>
          </div>
          <div className="commands">
            <div className="command fade">
              <Status done />
              <div>
                <div>{tab.cmd}</div>
                <small>{tab.sub}</small>
              </div>
            </div>
            <div className="command fade">
              <Status done />
              <div>
                <div>{tab.kpis.map((k) => `${k.k}: ${k.v}`).join(' · ')}</div>
                <small>Scoped via appointments, patients, doctors &amp; clinic_locations</small>
              </div>
            </div>
          </div>
          <p className="answer fade">{tab.summary}</p>
          <div className="hs-term-dots">
            {TABS.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                aria-label={`Show ${item.label}`}
                className={activeIdx === idx ? 'active' : ''}
                onClick={() => handleSelect(idx)}
              />
            ))}
          </div>
        </div>

        <div className="share-card fade" key={'card-' + tab.id}>
          <div className="thumbnail">
            <div className="invoice-scale">
              <AnalyticsPreviewCard tab={tab} />
            </div>
          </div>
          <div className="share-details">
            <div className="cap-url">
              <i />
              {tab.cardUrl}
            </div>
            <h4>{tab.cardTitle}</h4>
            <p>{tab.cardDesc}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <main>
      <section id="agents">
        <div className="container">
          <div className="intro">
            <div className="badge">
              <span>
                <Icon name="chart" />
              </span>
              Pro Analytics · CLMS
            </div>
            <h2>Clinic Performance &amp; Real-Time Analytics</h2>
            <p>
              Monitor <strong>patient footfall, WhatsApp booking rates, doctor consultation speed, and branch pharmacy stock</strong> across 4 interactive tabs — unlocked on the Pro plan.
            </p>
          </div>
          <Terminal />
          <ul className="features">
            {features.map(([icon, title, copy]) => (
              <li key={title}>
                <span className="feature-icon">
                  <Icon name={icon} />
                </span>
                <h3>{title}</h3> {copy}
              </li>
            ))}
          </ul>
          <div className="cta">
            <a href="https://healthsync-amber.vercel.app/?clinic=aster-prime-clinic" target="_blank" rel="noopener noreferrer">
              Explore Pro Analytics Live
              <Icon name="arrow" />
            </a>
          </div>
        </div>
      </section>
    </main>
  );
}
