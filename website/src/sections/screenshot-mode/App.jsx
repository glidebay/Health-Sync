"use client";
import React, { useEffect, useRef, useState } from 'react';

const clamp = (x) => Math.max(0, Math.min(1, x));
const mix = (a, b, t) => a + (b - a) * t;
const ease = (t, a, b) => {
    const x = clamp((t - a) / (b - a));
    return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};

function Icon({ type = 0 }) {
    return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
            {type === 0 ? (
                <>
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                    <polyline points="14 2 14 8 20 8" />
                    <line x1="8" y1="13" x2="16" y2="13" />
                    <line x1="8" y1="17" x2="13" y2="17" />
                </>
            ) : type === 1 ? (
                <path d="M5 9l-3 3 3 3M9 5l3-3 3 3M15 19l-3 3-3-3M19 9l3 3-3 3M2 12h20M12 2v20" />
            ) : type === 2 ? (
                <>
                    <path d="M6 9V2h12v7" />
                    <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
                    <rect x="6" y="14" width="12" height="8" />
                </>
            ) : (
                <>
                    <rect x="3" y="3" width="7" height="7" rx="1" />
                    <rect x="14" y="3" width="7" height="7" rx="1" />
                    <rect x="3" y="14" width="7" height="7" rx="1" />
                    <path d="M14 17.5h7M17.5 14v7" />
                </>
            )}
        </svg>
    );
}

const RX_FIELDS = [
    { key: 'patientName', label: 'Patient Name', x: 10, y: 23, value: 'Praveen John · 29M', hint: 'Drag on pad or use arrows to move' },
    { key: 'tokenNumber', label: 'Queue Token', x: 64, y: 23, value: 'Token: P001', hint: 'Drag anywhere on top-right header' },
    { key: 'diagnostics', label: 'Diagnostics', x: 10, y: 34, value: 'Adv: Viral fever · Rest & oral hydration', hint: 'Position beside Adv / findings line' },
    {
        key: 'medications',
        label: 'Rx Medicines',
        x: 10,
        y: 47,
        value: '1. Paracetamol 650mg — Qty 10 (1-0-1)\n2. Cetirizine 10mg — Qty 5 (0-0-1)\n3. Multivitamin Zinc — Qty 15 (1-0-0)',
        hint: 'Drag medicines block to fit your letterhead',
    },
    { key: 'doctorSignature', label: 'Signature', x: 56, y: 83, value: 'Dr. Sunny · MD', hint: 'Align directly above Signature line' },
];

const DEFAULT_COORDS = Object.fromEntries(RX_FIELDS.map((f) => [f.key, { x: f.x, y: f.y }]));

function Demo() {
    const ref = useRef(null);
    const sheetRef = useRef(null);
    const [scale, setScale] = useState(1);
    const [t, setT] = useState(0);
    const [manualField, setManualField] = useState(null);
    const [manualBg, setManualBg] = useState(null);
    const [manualView, setManualView] = useState(null);
    const [customCoords, setCustomCoords] = useState(null);
    const [draggingKey, setDraggingKey] = useState(null);
    const [manualSavedAt, setManualSavedAt] = useState(0);

    useEffect(() => {
        let raf;
        let last = performance.now();
        let elapsed = 0;
        let visible = true;
        const el = ref.current;
        const reduced = matchMedia('(prefers-reduced-motion: reduce)');
        const observer = new IntersectionObserver(
            ([entry]) => {
                visible = entry.isIntersecting;
            },
            { threshold: 0.1 }
        );
        observer.observe(el);
        const resize = new ResizeObserver(() => setScale(el.clientWidth / 640));
        resize.observe(el);

        function frame(now) {
            if (visible && !document.hidden && !reduced.matches) {
                elapsed = (elapsed + Math.min(48, now - last)) % 9200;
                setT(elapsed);
            } else if (reduced.matches) {
                setT(6400);
            }
            last = now;
            raf = requestAnimationFrame(frame);
        }
        raf = requestAnimationFrame(frame);
        return () => {
            cancelAnimationFrame(raf);
            observer.disconnect();
            resize.disconnect();
        };
    }, []);

    const hasManualEdit = Boolean(manualField || manualBg !== null || manualView !== null || customCoords);

    const autoField =
        t < 1100 ? 'patientName' :
            t < 3600 ? 'medications' :
                t < 4600 ? 'doctorSignature' :
                    'medications';

    const activeKey = manualField || autoField;
    const activeMeta = RX_FIELDS.find((f) => f.key === activeKey) || RX_FIELDS[3];

    const autoNameK = ease(t, 200, 950);
    const autoNameX = Math.round(mix(18, 10, autoNameK) * 10) / 10;
    const autoNameY = Math.round(mix(27, 23, autoNameK) * 10) / 10;

    const autoDragK = ease(t, 1200, 3400);
    const autoRxX = Math.round(mix(22, 10, autoDragK) * 10) / 10;
    const autoRxY = Math.round(mix(56, 47, autoDragK) * 10) / 10;

    const isAutoDraggingName = !hasManualEdit && t >= 200 && t <= 1050;
    const isAutoDraggingMed = !hasManualEdit && t >= 1200 && t <= 3500;
    const isAutoDragging = isAutoDraggingName || isAutoDraggingMed;

    const getFieldCoord = (key) => {
        if (customCoords?.[key]) return customCoords[key];
        if (!hasManualEdit && key === 'patientName') return { x: autoNameX, y: autoNameY };
        if (!hasManualEdit && key === 'medications') return { x: autoRxX, y: autoRxY };
        return DEFAULT_COORDS[key];
    };

    const activeCoord = getFieldCoord(activeKey);
    const autoPrintBg = t < 3650 || t >= 5200;
    const printBg = manualBg !== null ? manualBg : autoPrintBg;

    const autoPrintedView = t >= 5200 && t < 9000;
    const viewMode = manualView || (autoPrintedView ? 'printed' : 'calibrate');
    const printReveal = manualView === 'printed' ? 1 : ease(t, 5200, 5950);

    const autoSaving = t > 4700 && t < 5200;
    const autoToast = ease(t, 5400, 5750) * (1 - ease(t, 8450, 8850));
    const manualToast = manualSavedAt && performance.now() - manualSavedAt < 2200 ? 1 : 0;
    const toast = Math.max(autoToast, manualToast);

    const nudge = (dx, dy) => {
        const base = customCoords || DEFAULT_COORDS;
        const prev = base[activeKey];
        setManualField(activeKey);
        setManualView('calibrate');
        setCustomCoords({
            ...base,
            [activeKey]: {
                x: Math.round(Math.max(4, Math.min(74, prev.x + dx)) * 10) / 10,
                y: Math.round(Math.max(18, Math.min(86, prev.y + dy)) * 10) / 10,
            },
        });
    };

    const startDrag = (key, e) => {
        e.preventDefault();
        e.stopPropagation();
        const sheet = sheetRef.current;
        if (!sheet) return;
        const rect = sheet.getBoundingClientRect();
        const base = customCoords || DEFAULT_COORDS;
        const cur = base[key];
        const startLeftPx = (cur.x / 100) * rect.width;
        const startTopPx = (cur.y / 100) * rect.height;
        const offsetX = e.clientX - (rect.left + startLeftPx);
        const offsetY = e.clientY - (rect.top + startTopPx);

        setManualField(key);
        setManualView('calibrate');
        setDraggingKey(key);

        const onMove = (mv) => {
            const nx = ((mv.clientX - rect.left - offsetX) / rect.width) * 100;
            const ny = ((mv.clientY - rect.top - offsetY) / rect.height) * 100;
            setCustomCoords((prev) => ({
                ...(prev || DEFAULT_COORDS),
                [key]: {
                    x: Math.round(Math.max(4, Math.min(74, nx)) * 10) / 10,
                    y: Math.round(Math.max(18, Math.min(86, ny)) * 10) / 10,
                },
            }));
        };

        const onUp = () => {
            setDraggingKey(null);
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
        };

        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
    };

    const resetAuto = () => {
        setManualField(null);
        setManualBg(null);
        setManualView(null);
        setCustomCoords(null);
        setManualSavedAt(0);
    };

    return (
        <div className="demo" ref={ref} aria-label="Interactive Custom Prescription Pad Calibrator and Silent Print demonstration">
            <div className="stage" style={{ transform: `scale(${scale})` }}>
                <div className="cal-window">
                    <div className="cal-chrome">
                        <span className="cal-dots"><i /><i /><i /></span>
                        <div className="cal-mode-switch">
                            <button
                                type="button"
                                className={!hasManualEdit ? 'active auto-pill' : ''}
                                onClick={resetAuto}
                            >
                                Auto Demo
                            </button>
                            <button
                                type="button"
                                className={hasManualEdit && viewMode === 'calibrate' ? 'active' : ''}
                                onClick={() => setManualView('calibrate')}
                            >
                                Calibrate Pad
                            </button>
                            <button
                                type="button"
                                className={hasManualEdit && viewMode === 'printed' ? 'active' : ''}
                                onClick={() => {
                                    setManualView('printed');
                                    setManualSavedAt(performance.now());
                                    setTimeout(() => setManualSavedAt(0), 2200);
                                }}
                            >
                                Printed Rx
                            </button>
                        </div>
                        <span className="cal-badge-pill">
                            {!hasManualEdit ? (viewMode === 'printed' ? 'Auto · Printed' : 'Auto · Moving') : 'Manual · A4'}
                        </span>
                    </div>

                    {viewMode === 'calibrate' ? (
                        <>
                            <div className="cal-toggles">
                                <div className="cal-toggle-card">
                                    <div>
                                        <small>01 · Pad Setup</small>
                                        <b>Custom Rx Pad</b>
                                    </div>
                                    <span className="cal-switch on"><i /></span>
                                </div>
                                <button
                                    type="button"
                                    className="cal-toggle-card interactive"
                                    onClick={() => {
                                        setManualView('calibrate');
                                        setManualBg((v) => (v === null ? !autoPrintBg : !v));
                                    }}
                                    title="Toggle letterhead background graphic"
                                >
                                    <div>
                                        <small>02 · Paper Type</small>
                                        <b>{printBg ? 'Print Full Design (Blank A4)' : 'Text Only (Pre-printed Pad)'}</b>
                                    </div>
                                    <span className={'cal-switch ' + (printBg ? 'on' : 'off')}><i /></span>
                                </button>
                            </div>

                            <div className="cal-body">
                                <div className="cal-pad-pane">
                                    <div className="cal-pane-head">
                                        <b>Drag details onto your pad</b>
                                        <span>{draggingKey || isAutoDragging ? 'Moving...' : printBg ? 'Blank Paper' : 'Pre-printed'}</span>
                                    </div>

                                    {viewMode === 'calibrate' ? (
                                        <>
                                            <div className="cal-toggles">
                                                <div className="cal-toggle-card">
                                                    <div>
                                                        <small>01 · Pad Setup</small>
                                                        <b>Custom Rx Pad</b>
                                                    </div>
                                                    <span className="cal-switch on"><i /></span>
                                                </div>
                                                <button
                                                    type="button"
                                                    className="cal-toggle-card interactive"
                                                    onClick={() => {
                                                        setManualView('calibrate');
                                                        setManualBg((v) => (v === null ? !autoPrintBg : !v));
                                                    }}
                                                    title="Toggle letterhead background graphic"
                                                >
                                                    <div>
                                                        <small>02 · Paper Type</small>
                                                        <b>{printBg ? 'Print Full Design (Blank A4)' : 'Text Only (Pre-printed Pad)'}</b>
                                                    </div>
                                                    <span className={'cal-switch ' + (printBg ? 'on' : 'off')}><i /></span>
                                                </button>
                                            </div>
                                            <span>Rx</span>
                                        </div>

                                    <div className="cal-body">
                                        <div className="cal-pad-pane">
                                            <div className="cal-pane-head">
                                                <b>Drag details onto your pad</b>
                                                <span>{draggingKey || isAutoDragging ? 'Moving...' : printBg ? 'Blank Paper' : 'Pre-printed'}</span>
                                            </div>

                                            {RX_FIELDS.map((f) => {
                                                const isActive = f.key === activeKey;
                                                const pos = getFieldCoord(f.key);
                                                return (
                                                    <div
                                                        key={f.key}
                                                        role="button"
                                                        tabIndex={0}
                                                        onPointerDown={(e) => startDrag(f.key, e)}
                                                        className={
                                                            'cal-field-pin ' +
                                                            (isActive ? 'active ' : '') +
                                                            (draggingKey === f.key ? 'dragging ' : '') +
                                                            (f.key === 'medications' ? 'rx-main' : '')
                                                        }
                                                        style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
                                                        title="Drag to move anywhere on pad"
                                                    >
                                                        <span className="cal-pin-tag">✥ {f.label}</span>
                                                        <span className="cal-pin-val">{f.value}</span>
                                                    </div>
                                                );
                                            })}

                                            {isAutoDragging && (
                                                <svg
                                                    className="cal-auto-cursor"
                                                    style={{
                                                        left: `${isAutoDraggingName ? autoNameX + 16 : autoRxX + 18}%`,
                                                        top: `${isAutoDraggingName ? autoNameY + 4 : autoRxY + 7}%`,
                                                    }}
                                                    width="18"
                                                    height="22"
                                                    viewBox="0 0 17 24"
                                                >
                                                    <path d="M3 2v17l4-4 3 7 3-1-3-7h6z" stroke="white" strokeWidth="2" fill="#111" />
                                                </svg>
                                            )}

                                            <div className="cal-guide-x" style={{ left: `${activeCoord.x}%` }} />
                                            <div className="cal-guide-y" style={{ top: `${activeCoord.y}%` }} />

                                            <div className="cal-lh-footer">
                                                <span>Clinic Address · +91 94000 33158</span>
                                                <span>29 Oct 2026</span>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="cal-actions">
                                        <span className="cal-pdf-badge">PDF · Auto-Save</span>
                                        <button
                                            type="button"
                                            className={'cal-save-btn ' + (autoSaving ? 'saving' : '')}
                                            onClick={() => {
                                                setManualView('printed');
                                                setManualSavedAt(performance.now());
                                                setTimeout(() => setManualSavedAt(0), 2200);
                                            }}
                                        >
                                            Save &amp; Print Rx
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </>
                    ) : (
                        <div className="cal-printed-stage">
                            <div className="cal-printer-head">
                                <div className="cal-printer-slot">
                                    <span className="cal-printer-led" />
                                    <b>HealthSync Silent Print Bridge</b>
                                    <small>Windows App · No Print Dialog · A4 Portrait</small>
                                </div>
                                <div className="cal-print-meta">
                                    <span className="cal-pill-ok">✓ Printed (1 copy)</span>
                                    <span className="cal-pill-pdf">Rx_Praveen_P001.pdf Saved</span>
                                </div>
                            </div>

                            <div className="cal-field-grid">
                                {RX_FIELDS.map((f) => (
                                    <button
                                        type="button"
                                        key={f.key}
                                        onClick={() => {
                                            setManualField(f.key);
                                            setManualView('calibrate');
                                        }}
                                        className={'cal-chip ' + (f.key === activeKey ? 'active' : '')}
                                    >
                                        {f.label}
                                    </button>
                                ))}
                            </div>

                            <div className="cal-ctrl-pane">
                                <div className="cal-pane-head">
                                    <b>Adjust Position</b>
                                    <span className="cal-coords">X:{activeCoord.x}% · Y:{activeCoord.y}%</span>
                                </div>

                                <div className="cal-nudge-box">
                                    <span>Move / Nudge</span>
                                    <div className="cal-nudge-keys">
                                        <button type="button" className={isAutoDragging ? 'pressed' : ''} onClick={() => nudge(-1, 0)} aria-label="Move left">←</button>
                                        <button type="button" onClick={() => nudge(0, -1)} aria-label="Move up">↑</button>
                                        <button type="button" onClick={() => nudge(0, 1)} aria-label="Move down">↓</button>
                                        <button type="button" onClick={() => nudge(1, 0)} aria-label="Move right">→</button>
                                    </div>
                                </div>

                                <div className="cal-slider-group">
                                    <div>
                                        <span>Horizontal (X)</span>
                                        <b>{activeCoord.x}%</b>
                                    </div>
                                    <div className="cal-track"><i style={{ width: `${Math.min(100, (activeCoord.x / 76) * 100)}%` }} /></div>
                                    <div>
                                        <span>Vertical (Y)</span>
                                        <b>{activeCoord.y}%</b>
                                    </div>
                                    <div className="cal-track"><i style={{ width: `${Math.min(100, (activeCoord.y / 88) * 100)}%` }} /></div>
                                </div>

                                <div className="cal-actions">
                                    <span className="cal-pdf-badge">PDF · Auto-Save</span>
                                    <button
                                        type="button"
                                        className={'cal-save-btn ' + (autoSaving ? 'saving' : '')}
                                        onClick={() => {
                                            setManualView('printed');
                                            setManualSavedAt(performance.now());
                                            setTimeout(() => setManualSavedAt(0), 2200);
                                        }}
                                    >
                                        Save &amp; Print Rx
                                    </button>
                                </div>
                            </div>
                        </div>
        </>
                ) : (
                <div className="cal-printed-stage">
                    <div className="cal-printer-head">
                        <div className="cal-printer-slot">
                            <span className="cal-printer-led" />
                            <b>HealthSync Windows Printer</b>
                            <small>Direct Print · No Pop-ups · A4 Size</small>
                        </div>
                        <div className="cal-print-meta">
                            <span className="cal-pill-ok">✓ Printed (1 copy)</span>
                            <span className="cal-pill-pdf">Rx_Praveen_P001.pdf Saved</span>
                        </div>
                    </div>

                    <div className="cal-printed-feed">
                        <div
                            className={'cal-printed-paper ' + (printBg ? 'with-bg' : 'no-bg')}
                            style={{ transform: `translateY(${(1 - printReveal) * 28}px)`, opacity: 0.25 + 0.75 * printReveal }}
                        >
                            <div className="cal-letterhead printed">
                                <div className="cal-lh-mark">H</div>
                                <div>
                                    <strong>Bharath Medguru Clinic</strong>
                                    <small>Kochi · Multi-Specialty OPD · Reg #KL-4821</small>
                                </div>
                                <span>Rx</span>
                            </div>
                            <div className="cal-lh-rule" />

                            {RX_FIELDS.map((f) => {
                                const pos = getFieldCoord(f.key);
                                return (
                                    <div
                                        key={f.key}
                                        className={'cal-printed-field ' + (f.key === 'medications' ? 'rx-main' : '')}
                                        style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
                                    >
                                        {f.value}
                                    </div>
                                );
                            })}

                            <div className="cal-lh-footer printed">
                                <span>Get well soon! · +91 94000 33158</span>
                                <span>29 Oct 2026</span>
                            </div>
                        </div>

                        <div className="cal-printed-side">
                            <div className="cal-info-box">
                                <small>Paper Setting</small>
                                <b>{printBg ? 'Blank A4 + Header' : 'Pre-printed Pad Only'}</b>
                                <span>Prints in your exact layout with no pop-up windows.</span>
                            </div>
                            <div className="cal-info-box">
                                <small>Saved Copy</small>
                                <b>Rx_Praveen_P001.pdf</b>
                                <span>Saved automatically to the patient’s visit history.</span>
                            </div>
                            <button type="button" className="cal-back-btn" onClick={() => setManualView('calibrate')}>
                                ← Back &amp; Move Fields
                            </button>
                        </div>
                    </div>
                </div>
                )
}
            </div >

            <div className="toast" style={{ opacity: toast, transform: `translate(-50%, ${(1 - toast) * 10}px)` }}>
                <span>
                    <svg viewBox="0 0 16 16">
                        <path d="M3.5 8.5l3 3 6-7" fill="none" stroke="white" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                </span>
                Printed on A4 pad &amp; saved as PDF
            </div>
        </div >
    </div >
  );
}

const features = [
    ['Print on your own paper.', 'Line everything up using a photo of your clinic pad, then hide the background so only ink prints onto your physical sheets.'],
    ['Place every detail by hand.', 'Drag the patient name, token, advice, medicines, and signature where you want them—or fine-tune them with arrow keys.'],
    ['Every prescription saved.', 'Each finished consultation saves a clean PDF copy straight into that patient’s visit record.'],
    ['One-click instant print.', 'Preview the exact page layout and print directly from the HealthSync Windows app with no pop-up windows.'],
];

export default function App() {
    return (
        <main>
            <section id="screenshot">
                <div className="layout">
                    <div>
                        <div className="badge">
                            <span><Icon /></span>
                            Your Own Rx Pad
                        </div>
                        <h2>Keep your pad. Print cleanly.</h2>
                        <p>
                            Already use pre-printed prescription pads? Upload a copy of your clinic letterhead, line up your fields once, and <strong>print or save a PDF</strong> in one click.
                        </p>
                        <ul>
                            {features.map(([title, body], i) => (
                                <li key={title}>
                                    <span className="feature-icon"><Icon type={i} /></span>
                                    <div><h3>{title}</h3> {body}</div>
                                </li>
                            ))}
                        </ul>
                    </div>
                    <Demo />
                </div>
            </section>
        </main>
    );
}
