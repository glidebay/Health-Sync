"use client";
import { useEffect, useRef, useState } from 'react';

const CSV_STEPS = [
  {
    id: 'upload',
    step: '1. Upload File (CSV / XLSX)',
    badge: '.csv · .xlsx · .xls',
    title: 'Smart header & column auto-detection',
    desc: 'Maps brand_name, generic_name / salt composition, SKU, barcode, batch, expiry date, and quantity while skipping discontinued items automatically.',
    sampleColumns: ['brand_name', 'generic_name', 'sku', 'batch_no', 'expiry_date', 'qty'],
  },
  {
    id: 'preview',
    step: '2. Validate & Preview',
    badge: 'Duplicate SKU Guard',
    title: 'Catch invalid rows & restock matching SKUs',
    desc: 'Separates New Medicines from Existing (Restock) items, highlights Duplicate SKUs, lets you fix rows inline, and exports an import_errors audit CSV.',
    metrics: [
      { label: 'Total Rows', value: '1,240' },
      { label: 'Valid Rows', value: '1,228', tone: 'green' },
      { label: 'New Medicines', value: '864' },
      { label: 'Existing (Restock)', value: '364' },
      { label: 'Duplicate SKUs', value: '12', tone: 'amber' },
    ],
  },
  {
    id: 'results',
    step: '3. Import Summary',
    badge: 'FEFO Batch Sync',
    title: 'Streamed into HealthSync Pharmacy Inventory',
    desc: 'Cleanly ingests validated batches into Supabase FEFO stock so doctors can prescribe from live inventory on Day One.',
    sampleRows: [
      { brand: 'Dolo 650mg Tablet', generic: 'Paracetamol 650mg', batch: 'B-2026 · Exp 11/27', status: 'Restocked (+400)' },
      { brand: 'Amoxyclav 625', generic: 'Amoxicillin + Clavulanic Acid', batch: 'AMX-412 · Exp 08/27', status: 'New Medicine' },
      { brand: 'Cetzine 10mg', generic: 'Cetirizine Hydrochloride', batch: 'CTZ-109 · Exp 03/28', status: 'Restocked (+250)' },
    ],
  },
];

function Icon({ type }) {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={type === 'check' ? 2.5 : 2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {type === 'arrow' ? (
        <>
          <path d="M5 12h14" />
          <path d="m12 5 7 7-7 7" />
        </>
      ) : type === 'tag' ? (
        <>
          <path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z" />
          <circle cx="7.5" cy="7.5" r=".5" fill="currentColor" />
        </>
      ) : type === 'check' ? (
        <path d="M20 6 9 17l-5-5" />
      ) : type === 'sheet' ? (
        <>
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <path d="M14 2v6h6" />
          <path d="M8 13h8" />
          <path d="M8 17h8" />
        </>
      ) : (
        <>
          <rect width="14" height="14" x="8" y="8" rx="2" />
          <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />
        </>
      )}
    </svg>
  );
}

export default function App() {
  const [copied, setCopied] = useState(false);
  const [showFlow, setShowFlow] = useState(true);
  const [activeStepIdx, setActiveStepIdx] = useState(0);
  const timer = useRef();

  useEffect(() => () => clearTimeout(timer.current), []);

  async function copyCode() {
    try {
      await navigator.clipboard.writeText('9400033158');
    } catch {
      const text = document.createElement('textarea');
      text.value = '9400033158';
      text.style.position = 'fixed';
      text.style.opacity = '0';
      document.body.append(text);
      text.select();
      try {
        document.execCommand('copy');
      } catch {}
      text.remove();
    }
    setCopied(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 1800);
  }

  const currentStep = CSV_STEPS[activeStepIdx];

  return (
    <main className="page">
      <section className="migration" aria-labelledby="migration-title">
        <div className="migration-card">
          <div className="migration-top">
            <div className="copy">
              <span className="eyebrow">
                <Icon type="sheet" />
                HealthSync · MedicineCsvImportModal
              </span>
              <h2 id="migration-title">Import your existing medicine &amp; batch catalog</h2>
              <p>
                Upload any pharmacy <code>.csv</code> or <code>.xlsx</code> file. HealthSync auto-detects brand, generic molecule, SKU, batch, and expiry columns, lets staff fix rows inline, and streams 500-row chunks directly into FEFO stock.
              </p>
              <div className="cap-pills">
                <span>CSV / XLSX / XLS</span>
                <span>Inline Row Editor</span>
                <span>500-Row Streaming</span>
                <span>Error CSV Export</span>
              </div>
            </div>

            <div className="actions">
              <button
                type="button"
                className="import-button"
                aria-expanded={showFlow}
                onClick={() => setShowFlow((prev) => !prev)}
              >
                {showFlow ? 'Hide 3-Step Import' : 'Preview 3-Step CSV Import'}
                <Icon type="arrow" />
              </button>

              <div className="offer">
                <span className="tag">
                  <Icon type="tag" />
                </span>
                <span className="offer-text">
                  <strong>Day-1 Onboarding</strong>
                  <span> · Support</span>
                </span>
                <button
                  type="button"
                  onClick={copyCode}
                  className={copied ? 'code copied' : 'code'}
                  aria-label={copied ? 'Copied 9400033158' : 'Copy support number 9400033158'}
                >
                  9400033158
                  <Icon type={copied ? 'check' : 'copy'} />
                </button>
                <span aria-live="polite" className="sr-only">
                  {copied ? 'Number copied' : ''}
                </span>
              </div>
            </div>
          </div>

          {showFlow && (
            <div className="flow-drawer">
              <div className="flow-tabs" role="tablist" aria-label="Medicine CSV Import Steps">
                {CSV_STEPS.map((st, idx) => (
                  <button
                    key={st.id}
                    type="button"
                    role="tab"
                    aria-selected={activeStepIdx === idx}
                    className={'flow-tab' + (activeStepIdx === idx ? ' active' : '')}
                    onClick={() => setActiveStepIdx(idx)}
                  >
                    {st.step}
                  </button>
                ))}
              </div>

              <div className="flow-panel" role="tabpanel">
                <div className="flow-head">
                  <div>
                    <span className="flow-badge">{currentStep.badge}</span>
                    <h3>{currentStep.title}</h3>
                    <p>{currentStep.desc}</p>
                  </div>
                </div>

                {currentStep.sampleColumns && (
                  <div className="col-grid">
                    {currentStep.sampleColumns.map((col) => (
                      <code key={col} className="col-chip">
                        {col}
                      </code>
                    ))}
                  </div>
                )}

                {currentStep.metrics && (
                  <div className="metric-grid">
                    {currentStep.metrics.map((m) => (
                      <div key={m.label} className={'metric-box' + (m.tone ? ' tone-' + m.tone : '')}>
                        <span>{m.label}</span>
                        <strong>{m.value}</strong>
                      </div>
                    ))}
                  </div>
                )}

                {currentStep.sampleRows && (
                  <div className="sample-list">
                    {currentStep.sampleRows.map((row) => (
                      <div key={row.brand} className="sample-row">
                        <div>
                          <strong>{row.brand}</strong>
                          <span>{row.generic}</span>
                        </div>
                        <div className="sample-meta">
                          <span>{row.batch}</span>
                          <span className="status-pill">{row.status}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
