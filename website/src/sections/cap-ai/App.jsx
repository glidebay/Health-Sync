"use client";
import React, { useEffect, useRef, useState } from 'react';

const labels = ['Overview', '5 Workflows', 'FEFO Auto-Sync', 'CSV Import'];
const durations = [8600, 11500, 11500, 9600];
const title = 'Branch-Scoped FEFO Pharmacy Stock';
const summary =
  'Instead of one flat number, HealthSync separates each Medicine Card from its physical Expiry Batches per branch. Import bulk CSV/XLSX catalogs, raise Purchase Orders from Shortbook alerts, receive GRN batches, auto-deduct oldest expiry first (splitting Batch A & B), and return expiring packs.';

const csvChapters = [
  [0, '1. Upload File (CSV / XLSX / XLS)'],
  [8, '2. Validate, Deduplicate & Fix Inline'],
  [17, '3. 500-Row Chunked FEFO Batch Sync'],
];

const workflowChapters = [
  [0, '1. Medicine Directory'],
  [5, '2. Low-Stock Shortbook'],
  [10, '3. Purchase Orders (PO)'],
  [15, '4. GRN Goods Receipt'],
  [20, '5. Purchase Returns'],
];

const syncLines = [
  [0, 'Restrict Out-of-Stock Prescribing blocks any 0-stock medicine in Consultation.'],
  [5, 'Doctor signs off an Rx for 10 units -> locks appointment to stop double deduction.'],
  [10, 'FEFO picks oldest expiry first: consumes all 5 left in Batch A (Exp Jan 27).'],
  [15, 'Remaining 5 units split atomically into Batch B (Exp Aug 27) in one safe update.'],
  [20, 'Settings control Auto-Deduct ON/OFF, Low-Stock Limit, and Currency (₹ / $).'],
];

const descriptions = [
  [
    'Branch-scoped Master + Batches graph.',
    'Compare live branch stock bars against your low-stock threshold while keeping Dashboard, Doctor search, and Pharmacy totals identical.',
  ],
  [
    'Live Procurement & Stock Curve across 5 workflows.',
    'See stock dip below the threshold line in Shortbook, stay pending on PO, spike up on GRN receipt, and deduct cleanly on Returns.',
  ],
  [
    'Visual FEFO batch-depletion graph & safeguards.',
    'Watch Batch A drain to 0 first, split the remaining units into Batch B atomically, and enforce Settings -> Pharmacy Safeguards.',
  ],
  [
    'Bulk CSV & Excel Master Import (500-row streaming).',
    'Upload .csv, .xlsx, or .xls catalogs, auto-detect brand/molecule/SKU/expiry columns, fix invalid rows inline, export errors, and restock FEFO batches on Day One.',
  ],
];

const features = [
  [
    'layers',
    'Medicine Master vs. Batches.',
    'Separates fixed medicine identity (SKU, brand, molecule, min reorder level) from physical batches with quantities and expiry dates.',
  ],
  [
    'building',
    'Strict Per-Branch Isolation.',
    'Every clinic branch tracks its own live batch counts so Dashboard, Consultation search, and Pharmacy Stock never drift out of sync.',
  ],
  [
    'po',
    'Low-Stock Shortbook to PO.',
    'Auto-flags items at zero or below your threshold so staff raise supplier Purchase Orders cleanly without altering shelf stock early.',
  ],
  [
    'grn',
    'GRN Delivery & Supplier Returns.',
    'GRN creates batches with exact batch numbers and expiry dates; Purchase Returns deduct expired, damaged, or excess packs back to suppliers.',
  ],
  [
    'split',
    'Atomic Multi-Batch FEFO Split.',
    'If 10 units are prescribed when Batch A has 5 left, sign-off locks the visit and splits 5 from Batch A + 5 from Batch B in one step.',
  ],
  [
    'sheet',
    'CSV / XLSX Master Catalog Import.',
    'Auto-maps brand, generic, SKU, batch & expiry columns, lets staff edit invalid rows inline, exports Error CSVs, and streams 500-row chunks into FEFO stock.',
  ],
];

function Icon({ type = 'pill' }) {
  const paths = {
    pill: ['m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z', 'm8.5 8.5 7 7'],
    Overview: ['M15 12H3', 'M17 18H3', 'M21 6H3'],
    '5 Workflows': ['M10 12h11', 'M10 18h11', 'M10 6h11', 'M4 10h2', 'M4 6h1v4', 'M6 18H4c0-1 2-2 2-3s-1-1.5-2-1'],
    'FEFO Auto-Sync': ['M13 2 3 14h8l-1 8 11-12h-8z'],
    'CSV Import': ['M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z', 'M14 2v6h6', 'M8 13h8', 'M8 17h8'],
    sheet: ['M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z', 'M14 2v6h6', 'M8 13h8', 'M8 17h8'],
    layers: ['M12 2 2 7l10 5 10-5-10-5Z', 'm2 17 10 5 10-5', 'm2 12 10 5 10-5'],
    building: ['M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z', 'M10 6h4', 'M10 10h4', 'M10 14h4'],
    po: ['M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2', 'M9 2h6v4H9z', 'M9 12h6', 'M9 16h4'],
    grn: ['m16 16 2 2 4-4', 'M21 10V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l2-1.14'],
    split: ['M16 3h5v5', 'M8 3H3v5', 'M12 22v-8.3a4 4 0 0 0-1.172-2.872L3 3', 'm15 9 6-6'],
    shield: ['M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z', 'm9 12 2 2 4-4'],
  };
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {(paths[type] || paths.pill).map((d, i) => <path d={d} key={i} />)}
    </svg>
  );
}

const clamp = (x) => Math.max(0, Math.min(1, x));
function TypeText({ text, k }) {
  const n = Math.round(text.length * clamp(k));
  return <>{text.slice(0, n)}{n > 0 && n < text.length && <i className="caret" />}</>;
}

const WORKFLOW_SCREENS = [
  {
    crumb: 'Pharmacy Stock / Tab 1 · Medicine Directory',
    title: 'Branch Medicine Catalog (₹)',
    badge: 'Edit & Pricing Ready',
    badgeTone: 'blue',
    hint: 'Branch-isolated catalog: totals always match Dashboard & Consultation search.',
    rows: [
      ['Dolo 650mg (MED-0142)', 'Paracetamol IP · ₹35.00', '145 avail'],
      ['Cetirizine 10mg (MED-0089)', 'Antihistamine · ₹18.00', '8 avail · Low'],
    ],
    footerLeft: '2 Batches in Main Branch · Legacy fallback ready',
    cta: '+ Add / Edit Medicine',
    ctaTone: 'blue',
  },
  {
    crumb: 'Pharmacy Stock / Tab 2 · Low-Stock Shortbook',
    title: 'Auto-Flagged Reorder Queue',
    badge: 'Threshold: <= 10 units',
    badgeTone: 'amber',
    hint: 'Flags every medicine at 0 (Out of Stock) or at/below Settings threshold.',
    rows: [
      ['Amoxicillin 500mg', 'Out of Stock · Blocked in Rx', '0 left'],
      ['Cetirizine 10mg', 'Below threshold (8 <= 10)', '8 left'],
    ],
    footerLeft: 'Shortbook -> Select items for instant PO',
    cta: 'Create Supplier PO',
    ctaTone: 'blue',
  },
  {
    crumb: 'Pharmacy Stock / Tab 3 · Purchase Orders',
    title: 'Purchase Order · PO-2026-041',
    badge: 'Ordered · Not Stocked Yet',
    badgeTone: 'blue',
    hint: 'Create POs from Suppliers with Qty, Free packs, PTR, Discount & GST.',
    rows: [
      ['Supplier: Apex Pharma', 'Amoxicillin 500mg · 50 Qty', 'PTR ₹62 · GST 12%'],
      ['Delivery: HealthSync Main', 'Cetirizine 10mg · 30 Qty', 'Est. ₹4,120.00'],
    ],
    footerLeft: 'Shelf stock stays unchanged until GRN receipt',
    cta: 'Receive as GRN ->',
    ctaTone: 'green',
  },
  {
    crumb: 'Pharmacy Stock / Tab 4 · GRN Goods Receipt',
    title: 'Receive Stock · INV-2026-881',
    badge: 'Creates Physical Batches',
    badgeTone: 'green',
    hint: 'Enter Batch No & Expiry against a PO to increase live branch stock immediately.',
    rows: [
      ['Batch B204 · Amoxicillin', 'Exp: 2028-06-30 · MRP ₹84', '+50 units In'],
      ['Batch C118 · Cetirizine', 'Exp: 2028-03-15 · MRP ₹18', '+30 units In'],
    ],
    footerLeft: 'Live KPI & Doctor search updated instantaneously',
    cta: 'GRN Stock Confirmed ✓',
    ctaTone: 'green',
  },
  {
    crumb: 'Pharmacy Stock / Tab 5 · Purchase Returns',
    title: 'Purchase Return / Debit Note',
    badge: 'Expired / Damaged Out',
    badgeTone: 'amber',
    hint: 'Return damaged, expired, or excess packs to suppliers & deduct batch qty.',
    rows: [
      ['Batch A102 · Near Expiry', 'Reason: Expired · Apex Pharma', '-12 units'],
      ['Credit Note Auto-Calc', 'Unit PTR ₹24.00', '₹288.00 Credit'],
    ],
    footerLeft: 'Batch A102 deducted cleanly from branch stock',
    cta: 'Return Confirmed ✓',
    ctaTone: 'amber',
  },
];

const STOCK_BARS = [
  { name: 'Dolo 650', main: 45, br2: 32, color: '#2563eb' },
  { name: 'Amox 500', main: 8, br2: 24, color: '#d97706' },
  { name: 'Cetzine 10', main: 28, br2: 18, color: '#059669' },
  { name: 'Azithro', main: 4, br2: 14, color: '#dc2626' },
];

const WORKFLOW_POINTS = [
  [22, 42],
  [92, 74],
  [162, 78],
  [232, 20],
  [302, 34],
];

function AnimatedScreen({ scene, step, time }) {
  if (scene === 0) {
    // Visual architecture card + Branch Stock vs Reorder Threshold Bar Graph
    const phase = time < 2800 ? 0 : time < 5700 ? 1 : 2;
    return (
      <div className="invoice" key="arch">
        <div className="chrome">
          <div className="dots"><i /><i /><i /></div>
          <div className="url">HealthSync · Branch-Scoped FEFO Graph</div>
          <div style={{ width: 34 }} />
        </div>
        <aside>
          <div className="brand"><b>H</b>HealthSync</div>
          <nav>
            {['Dashboard', 'Consultation', 'Pharmacy Stock', 'Settings'].map((t) => (
              <div key={t} className={t === 'Pharmacy Stock' ? 'selected' : ''}>{t}</div>
            ))}
          </nav>
        </aside>
        <div className="invoice-main">
          <div className="crumb">Architecture &bull; Branch location_id Isolation</div>
          <div className="inv-head-row">
            <h4>Branch Stock &amp; Threshold Graph</h4>
            <span className="draft green">Dashboard = Rx = Stock</span>
          </div>

          <div className="graph-panel">
            <div className="graph-head">
              <b>Units per Medicine (Main vs. Branch 2)</b>
              <span className="graph-legend"><i className="dot-b" />Main <i className="dot-g" />Branch 2 <i className="dot-r" />Min (10)</span>
            </div>
            <svg viewBox="0 0 440 118" className="svg-chart" aria-hidden="true">
              <line x1="38" y1="90" x2="426" y2="90" stroke="#e2e8f0" strokeWidth="1" />
              <line x1="38" y1="74.8" x2="426" y2="74.8" stroke="#ef4444" strokeWidth="1.2" strokeDasharray="4 3" />
              <text x="34" y="77.5" textAnchor="end" fontSize="8" fill="#dc2626" fontWeight="700">Min 10</text>
              <text x="34" y="20" textAnchor="end" fontSize="8" fill="#94a3b8" fontWeight="600">50</text>
              <text x="34" y="92" textAnchor="end" fontSize="8" fill="#94a3b8" fontWeight="600">0</text>
              {STOCK_BARS.map((b, i) => {
                const gx = 54 + i * 94;
                const h1 = Math.max(5, Math.min(72, (b.main / 50) * 76));
                const h2 = Math.max(5, Math.min(72, (b.br2 / 50) * 76));
                return (
                  <g key={b.name}>
                    <rect x={gx} y={90 - h1} width="22" height={h1} rx="4" fill={b.main <= 10 ? '#f59e0b' : '#2563eb'} />
                    <rect x={gx + 26} y={90 - h2} width="22" height={h2} rx="4" fill="#10b981" />
                    <text x={gx + 11} y={85 - h1} textAnchor="middle" fontSize="8.5" fill="#0f172a" fontWeight="700">{b.main}</text>
                    <text x={gx + 37} y={85 - h2} textAnchor="middle" fontSize="8.5" fill="#047857" fontWeight="700">{b.br2}</text>
                    <text x={gx + 24} y="106" textAnchor="middle" fontSize="9.5" fill="#475569" fontWeight="600">{b.name}</text>
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="arch-strip">
            <div className={'arch-chip ' + (phase === 0 ? 'lit' : '')}>
              <small>1. Master</small><b>SKU + Reorder</b>
            </div>
            <div className={'arch-chip ' + (phase === 1 ? 'lit' : '')}>
              <small>2. Batches</small><b>FEFO Expiry</b>
            </div>
            <div className={'arch-chip ' + (phase === 2 ? 'lit' : '')}>
              <small>3. Live Sync</small><b>Isolated / Branch</b>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (scene === 2) {
    // Interactive FEFO batch splitting graph & Settings safeguards animation
    const stage = Math.min(4, step);
    const aLeft = stage < 2 ? 5 : 0;
    const bLeft = stage < 3 ? 40 : 35;
    const totalLeft = aLeft + bLeft;
    const aPct = (aLeft / 5) * 100;
    const bPct = (bLeft / 40) * 100;
    const deducted = stage < 2 ? 0 : stage === 2 ? 5 : 10;
    return (
      <div className="invoice" key="fefo">
        <div className="chrome">
          <div className="dots"><i /><i /><i /></div>
          <div className="url">Consultation Sign-Off · Atomic FEFO Graph</div>
          <div style={{ width: 34 }} />
        </div>
        <aside>
          <div className="brand"><b>H</b>HealthSync</div>
          <nav>
            {['Dashboard', 'Consultation', 'Pharmacy Stock', 'Settings'].map((t) => (
              <div key={t} className={t === (stage === 0 || stage === 4 ? 'Settings' : 'Consultation') ? 'selected' : ''}>{t}</div>
            ))}
          </nav>
        </aside>
        <div className="invoice-main">
          <div className="crumb">Rx Complete &rarr; {stage >= 1 ? 'Row Locked (FOR UPDATE)' : '0-Stock Guard ON'}</div>
          <div className="inv-head-row">
            <h4>Prescribe: Dolo 650mg &times; 10 Units</h4>
            <span className={'draft ' + (stage >= 3 ? 'green' : 'blue')}>
              {stage === 0 ? '0-Stock Blocked' : `Deducted: ${deducted}/10`}
            </span>
          </div>

          <div className="fefo-split">
            <div className={'batch-box ' + (stage === 2 ? 'hit' : aLeft === 0 ? 'empty' : '')}>
              <div className="batch-meta">
                <div>
                  <small>Batch A &bull; Oldest Expiry (Jan 2027)</small>
                  <b>{aLeft} / 5 Units Left {stage >= 2 && <em>(-5 Taken First)</em>}</b>
                </div>
                <span className="pill-badge">{aLeft === 0 ? 'Depleted' : 'FEFO #1'}</span>
              </div>
              <div className="bar-track"><span className="bar-fill a" style={{ width: `${aPct}%` }} /></div>
            </div>

            <div className={'batch-box ' + (stage === 3 ? 'hit' : '')}>
              <div className="batch-meta">
                <div>
                  <small>Batch B &bull; Next Expiry (Aug 2027)</small>
                  <b>{bLeft} / 40 Units Left {stage >= 3 && <em>(-5 Split Taken)</em>}</b>
                </div>
                <span className="pill-badge">{stage >= 3 ? 'Split Updated' : 'Next Queue'}</span>
              </div>
              <div className="bar-track"><span className="bar-fill b" style={{ width: `${bPct}%` }} /></div>
            </div>
          </div>

          <div className="stock-foot">
            <span className="stock-foot-note">
              Remaining: {totalLeft} &bull; Auto-Deduct: ON &bull; ₹
            </span>
            <div className={'send ' + (stage >= 3 ? 'green' : '')}>
              {stage >= 3 ? 'Rx & Stock Synced' : 'Sign Off Rx (10)'}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (scene === 3) {
    const cStep = Math.min(2, Math.floor((time / durations[3]) * 3));
    return (
      <div className="invoice" key="csv">
        <div className="chrome">
          <div className="dots"><i /><i /><i /></div>
          <div className="url">MedicineCsvImportModal &bull; CSV / XLSX / XLS</div>
          <div style={{ width: 34 }} />
        </div>
        <aside>
          <div className="brand"><b>H</b>HealthSync</div>
          <nav>
            {['Dashboard', 'Consultation', 'Pharmacy Stock', 'Settings'].map((t) => (
              <div key={t} className={t === 'Pharmacy Stock' ? 'selected' : ''}>{t}</div>
            ))}
          </nav>
        </aside>
        <div className="invoice-main">
          <div className="crumb">Bulk Catalog Sync &bull; Step {cStep + 1} of 3</div>
          <div className="inv-head-row">
            <h4>
              {cStep === 0
                ? 'Upload .csv / .xlsx Formulary'
                : cStep === 1
                ? 'Validate & Fix Rows Inline'
                : 'Streamed to FEFO Batch Stock'}
            </h4>
            <span className={'draft ' + (cStep === 2 ? 'green' : cStep === 1 ? 'amber' : 'blue')}>
              {cStep === 0 ? 'Auto Column Alias' : cStep === 1 ? '1,228 / 1,240 Valid' : '500-Row Chunks'}
            </span>
          </div>

          <div className="csv-metrics-bar">
            <div><small>Total Rows</small><b>1,240</b></div>
            <div><small>Valid</small><b className="green">1,228</b></div>
            <div><small>New SKUs</small><b>864</b></div>
            <div><small>Restock</small><b>364</b></div>
            <div><small>Duplicates</small><b style={{ color: '#b45309' }}>12</b></div>
          </div>

          <div className="stock-rows compact">
            {[
              ['Dolo 650mg Tablet', 'Paracetamol 650mg · B-2026 (Exp 11/27)', 'Restocked (+400)'],
              ['Amoxyclav 625', 'Amoxicillin + Clavulanic · AMX-412 (08/27)', 'New Medicine'],
              ['Cetzine 10mg', 'Cetirizine Hydrochloride · CTZ-109 (03/28)', 'Restocked (+250)'],
            ].map(([c1, c2, c3]) => (
              <div className="stock-card-row" key={c1}>
                <div>
                  <b>{c1}</b>
                  <small>{c2}</small>
                </div>
                <span className="stock-val green">{c3}</span>
              </div>
            ))}
          </div>

          <div className="stock-foot">
            <span className="stock-foot-note">Error CSV Export &bull; Day-1 Onboarding: 9400033158</span>
            <div className={'send ' + (cStep === 2 ? 'green' : '')}>
              {cStep === 2 ? 'FEFO Stock Synced ✓' : 'Import Valid Rows'}
            </div>
          </div>
        </div>
      </div>
    );
  }

  const card = WORKFLOW_SCREENS[Math.min(4, step)] || WORKFLOW_SCREENS[0];
  const activePt = WORKFLOW_POINTS[Math.min(4, step)];
  return (
    <div className="invoice" key="workflows">
      <div className="chrome">
        <div className="dots"><i /><i /><i /></div>
        <div className="url">healthsync-amber.vercel.app/?clinic=healthsync-clinic</div>
        <div style={{ width: 34 }} />
      </div>
      <aside>
        <div className="brand"><b>H</b>HealthSync</div>
        <nav>
          {['Dashboard', 'Consultation', 'Pharmacy Stock', 'Settings'].map((t) => (
            <div key={t} className={t === 'Pharmacy Stock' ? 'selected' : ''}>{t}</div>
          ))}
        </nav>
      </aside>
      <div className="invoice-main">
        <div className="crumb">{card.crumb}</div>
        <div className="inv-head-row">
          <h4>{card.title}</h4>
          <span className={'draft ' + card.badgeTone}>{card.badge}</span>
        </div>

        <div className="wf-graph-box">
          <div className="wf-graph-meta">
            <b>Live Shelf Stock Curve</b>
            <small>{card.hint}</small>
          </div>
          <svg viewBox="0 0 340 94" className="wf-svg" aria-hidden="true">
            <defs>
              <linearGradient id="wfGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#2563eb" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#2563eb" stopOpacity="0.02" />
              </linearGradient>
            </defs>
            <line x1="12" y1="62" x2="328" y2="62" stroke="#ef4444" strokeWidth="1" strokeDasharray="4 3" />
            <text x="326" y="57" textAnchor="end" fontSize="8" fill="#dc2626" fontWeight="700">Alert: 10</text>
            <path d="M 22,42 L 92,74 L 162,78 L 232,20 L 302,34 L 302,86 L 22,86 Z" fill="url(#wfGrad)" />
            <polyline fill="none" stroke="#2563eb" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" points="22,42 92,74 162,78 232,20 302,34" />
            {WORKFLOW_POINTS.map(([px, py], idx) => (
              <g key={idx}>
                <circle cx={px} cy={py} r={idx === step ? 5.5 : 3.5} fill={idx === step ? '#b45309' : '#fff'} stroke="#2563eb" strokeWidth="2" />
                <text x={px} y="88" textAnchor="middle" fontSize="8" fill={idx === step ? '#0f172a' : '#64748b'} fontWeight={idx === step ? '700' : '500'}>
                  {['Dir', 'Short', 'PO', 'GRN', 'Ret'][idx]}
                </text>
              </g>
            ))}
            <circle cx={activePt[0]} cy={activePt[1]} r="9.5" fill="none" stroke="#f59e0b" strokeWidth="1.8" opacity="0.75" />
          </svg>
        </div>

        <div className="stock-rows compact">
          {card.rows.map(([c1, c2, c3]) => (
            <div className="stock-card-row" key={c1}>
              <div>
                <b>{c1}</b>
                <small>{c2}</small>
              </div>
              <span className="stock-val">{c3}</span>
            </div>
          ))}
        </div>

        <div className="stock-foot">
          <span className="stock-foot-note">{card.footerLeft}</span>
          <div className={'send ' + card.ctaTone}>{card.cta}</div>
        </div>
      </div>
    </div>
  );
}

function Demo() {
  const [scene, setScene] = useState(0);
  const [cycle, setCycle] = useState(0);
  const [time, setTime] = useState(0);
  const [scale, setScale] = useState(1);
  const [playing, setPlaying] = useState(true);
  const [pausedByUser, setPausedByUser] = useState(false);

  const root = useRef(null);
  const clock = useRef(0);
  const buttons = useRef([]);
  const [pill, setPill] = useState({ x: 0, w: 94 });

  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setScale(e.contentRect.width / 1040));
    if (root.current) ro.observe(root.current);
    const io = new IntersectionObserver(([e]) => setPlaying(e.isIntersecting), { rootMargin: '-15% 0px -15% 0px' });
    if (root.current) io.observe(root.current);
    return () => { ro.disconnect(); io.disconnect(); };
  }, []);

  useEffect(() => { clock.current = 0; setTime(0); }, [scene, cycle]);

  useEffect(() => {
    let frame, previous = performance.now();
    function run(now) {
      const delta = Math.min(48, now - previous);
      previous = now;
      if (playing && !pausedByUser && !document.hidden) {
        clock.current += delta;
        setTime(clock.current);
        if (clock.current >= durations[scene]) {
          setScene((s) => (s + 1) % 4);
          setCycle((s) => s + 1);
          return;
        }
      }
      frame = requestAnimationFrame(run);
    }
    frame = requestAnimationFrame(run);
    return () => cancelAnimationFrame(frame);
  }, [scene, cycle, playing, pausedByUser]);

  useEffect(() => {
    const b = buttons.current[scene];
    if (b) setPill({ x: b.offsetLeft - 6, w: b.offsetWidth });
  }, [scene]);

  const pick = (i) => {
    setPausedByUser(false);
    setScene(i);
    setCycle((n) => n + 1);
  };

  const progressRatio = clamp(time / durations[scene]);
  const seconds = Math.min(24.9, progressRatio * 25);
  const activeStep = Math.min(4, Math.floor((seconds / 25) * 5));
  const activeCsvStep = Math.min(2, Math.floor((seconds / 25) * 3));
  const titleK = (() => {
    const k = clamp((time - 350) / 700);
    return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
  })();

  const jumpToStep = (stepIdx, total = 5) => {
    clock.current = (stepIdx / total) * durations[scene] + 80;
    setTime(clock.current);
  };

  const titleDisplay =
    scene === 0 ? (
      titleK <= 0 ? (
        <span className="muted">Pharmacy Stock · FEFO Engine</span>
      ) : (
        <TypeText text={title} k={titleK} />
      )
    ) : (
      title
    );

  return (
    <div className="demo">
      <div className="stage" ref={root}>
        <button
          type="button"
          className={'stage-play-toggle ' + (pausedByUser ? 'paused' : '')}
          onClick={() => setPausedByUser((p) => !p)}
          title={pausedByUser ? 'Resume animation' : 'Pause animation'}
        >
          {pausedByUser ? 'Resume Demo' : 'Pause Demo'}
        </button>

        <div className="canvas-space" style={{ aspectRatio: '1040 / 600' }}>
          <div className="canvas" style={{ transform: `scale(${scale})` }} aria-hidden="true">
            <div className="peach">
              <div className="player">
                <header>
                  <img src="/images/healthsync-logo.png" alt="HealthSync" style={{ objectFit: 'contain', background: '#fff', padding: 3 }} />
                  <div>
                    <div className="video-title">{titleDisplay}</div>
                    <div className="byline">Pharmacy Module &bull; HealthSync Clinic</div>
                  </div>
                </header>
                <div className="screen">
                  <div className="mini-invoice">
                    <AnimatedScreen scene={scene} step={activeStep} time={time} />
                  </div>
                  <img
                    src="/images/doctor-presenter.jpg"
                    alt="Doctor presenter"
                    style={{
                      position: 'absolute',
                      bottom: '4%',
                      right: '2.2%',
                      width: '12%',
                      aspectRatio: '1',
                      borderRadius: '50%',
                      objectFit: 'cover',
                      boxShadow: '0 8px 20px #0004',
                      border: '2px solid #fff',
                    }}
                  />
                  {scene === 1 && (
                    <div className="chapter-caption" key={activeStep}>
                      {workflowChapters[activeStep]?.[1]}
                    </div>
                  )}
                  {scene === 2 && (
                    <div className="subtitles" key={activeStep}>
                      <span>{syncLines[activeStep]?.[1]}</span>
                    </div>
                  )}
                  {scene === 3 && (
                    <div className="chapter-caption" key={activeCsvStep}>
                      {csvChapters[activeCsvStep]?.[1]}
                    </div>
                  )}
                </div>
                <footer>
                  <div className="timeline">
                    <span className="progress" style={{ width: `${(seconds / 25) * 100}%` }} />
                    {workflowChapters.slice(1).map(([s]) => (
                      <i className="tick" key={s} style={{ left: `${(s / 25) * 100}%` }} />
                    ))}
                    <i className="knob" style={{ left: `${(seconds / 25) * 100}%` }} />
                  </div>
                  <div className="times">
                    <span>0:{String(Math.floor(seconds)).padStart(2, '0')}</span>
                    <span>0:25</span>
                  </div>
                </footer>
              </div>

              <div className="sidebar">
                <header>
                  <span className="side-heading"><span className="cap-icon"><i /></span>{labels[scene]}</span>
                  <span className={scene === 0 && time < 3800 ? 'writing' : 'ready'}>
                    {scene === 0
                      ? time < 3800
                        ? 'Mapping'
                        : '4 Pillars'
                      : scene === 1
                      ? `Tab ${activeStep + 1}/5`
                      : scene === 2
                      ? 'Atomic FEFO'
                      : `Step ${activeCsvStep + 1}/3`}
                  </span>
                </header>
                <div className="side-body" key={`${scene}-${cycle}`}>
                  {scene === 0 ? (
                    <div className="summary">
                      <small>How Inventory Works</small>
                      <div className="summary-title"><TypeText text={title} k={titleK} /></div>
                      <small>Plain-English Breakdown</small>
                      <p><TypeText text={summary} k={(time - 800) / 4400} /></p>
                    </div>
                  ) : scene === 1 ? (
                    <div className="side-split">
                      <div className="chapters">
                        {workflowChapters.map(([s, labelText], i) => (
                          <div
                            className={'chapter ' + (i === activeStep ? 'active' : '')}
                            key={s}
                            onClick={() => jumpToStep(i)}
                            style={{ cursor: 'pointer' }}
                          >
                            <time>0:{String(s).padStart(2, '0')}</time>
                            <span>{labelText}</span>
                          </div>
                        ))}
                      </div>
                      <div className="side-safeguards">
                        <small>Settings &rarr; Pharmacy Safeguards</small>
                        <div><span>0-Stock Block</span><b>ON</b></div>
                        <div><span>FEFO Auto-Deduct</span><b>ON</b></div>
                        <div><span>Low-Stock Limit</span><b>10 units</b></div>
                      </div>
                    </div>
                  ) : scene === 2 ? (
                    <div className="side-split">
                      <div className="transcript">
                        {syncLines.map(([s, textLine], i) => (
                          <div
                            className={'line ' + (i === activeStep ? 'active' : '')}
                            key={s}
                            onClick={() => jumpToStep(i)}
                            style={{ cursor: 'pointer' }}
                          >
                            <time>0:{String(s).padStart(2, '0')}</time>
                            <span>{textLine}</span>
                          </div>
                        ))}
                      </div>
                      <div className="side-safeguards">
                        <small>Branch Currency &amp; Alert Sync</small>
                        <div><span>Format</span><b>₹ / $</b></div>
                        <div><span>SQL Lock</span><b>FOR UPDATE</b></div>
                      </div>
                    </div>
                  ) : (
                    <div className="side-split">
                      <div className="chapters">
                        {csvChapters.map(([s, labelText], i) => (
                          <div
                            className={'chapter ' + (i === activeCsvStep ? 'active' : '')}
                            key={s}
                            onClick={() => jumpToStep(i, 3)}
                            style={{ cursor: 'pointer' }}
                          >
                            <time>0:{String(s).padStart(2, '0')}</time>
                            <span>{labelText}</span>
                          </div>
                        ))}
                      </div>
                      <div className="side-safeguards">
                        <small>MedicineCsvImportModal · Bulk Sync</small>
                        <div><span>Formats</span><b>CSV / XLSX / XLS</b></div>
                        <div><span>Chunk Speed</span><b>500 rows/batch</b></div>
                        <div><span>Onboarding</span><b>9400033158</b></div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
        <div className="tabs">
          <div className="pill" style={{ width: pill.w, transform: `translateX(${pill.x}px)` }}>
            <span style={{ width: `${(time / durations[scene]) * 100}%` }} />
          </div>
          {labels.map((label, i) => (
            <button ref={(e) => (buttons.current[i] = e)} aria-pressed={scene === i} key={label} onClick={() => pick(i)}>
              <Icon type={label} />
              {label}
            </button>
          ))}
        </div>
      </div>
      <p className="description" key={scene}>
        <strong>{descriptions[scene][0]}</strong> {descriptions[scene][1]}
      </p>
    </div>
  );
}

export default function App() {
  return (
    <main>
      <section id="ai">
        <div className="container">
          <div className="intro">
            <div className="badge"><span><Icon type="pill" /></span>Pharmacy Stock &amp; FEFO</div>
            <h1>Every batch, purchase order, and prescription synced</h1>
            <p>
              Separates medicines from expiry batches per branch — connecting Shortbook alerts, POs, GRN receipts, Returns, and doctor prescriptions in <em>one FEFO flow</em>.
            </p>
          </div>
          <Demo />
          <ul className="features">
            {features.map(([icon, lead, body]) => (
              <li key={lead}>
                <div className="feature-icon"><Icon type={icon} /></div>
                <strong>{lead}</strong> {body}
              </li>
            ))}
          </ul>
        </div>
      </section>
    </main>
  );
}
