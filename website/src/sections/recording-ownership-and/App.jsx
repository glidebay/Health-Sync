"use client";
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';

const modes = [
  {
    label: '1. Branch & PIN',
    name: 'Clinic Gateway & 4-Digit PIN',
    note: '?clinic=aster-prime-clinic · Split Login',
    path: 'resolve_clinic_gateway() · Branch Locked',
    lead: 'Step 1 · Branch & PIN.',
    body: 'Staff pick their Aster Prime branch and unlock the workstation with a 4-digit security PIN.',
    voice: 'Step one: Clinic Branch Selection and PIN Security. Staff select their Aster Prime Clinic branch and unlock their isolated workstation using a four-digit security PIN.',
    fileName: 'step-1-branch-pin.live',
    fileMeta: 'Step 1 · Gateway & Isolation',
  },
  {
    label: '2. WhatsApp & Pass',
    name: 'WhatsApp Bot & Live /ticket Pass',
    note: 'Hi -> Slot -> /request & /ticket Link',
    path: 'POST /webhook · Token #P014 Ready',
    lead: 'Step 2 · WhatsApp & Pass.',
    body: 'Patients reply Hi on WhatsApp to book open slots with double-booking guards and a live /ticket browser pass.',
    voice: 'Step two: WhatsApp Booking and Digital Pass. Patients reply Hi on WhatsApp or open a prefilled request link to book a slot and track their queue position live in the browser.',
    fileName: 'step-2-whatsapp-ticket.live',
    fileMeta: 'Step 2 · Self-Book & Digital Ticket',
  },
  {
    label: '3. Queue & Shift',
    name: 'Assistant Desk & Rescheduling',
    note: 'Walk-ins · +15m..+60m · Promote Gap',
    path: 'reschedule_alert() · Queue Updated',
    lead: 'Step 3 · Queue & Shift.',
    body: 'Merges WhatsApp and walk-in patients, applies +15m to +60m delays, fills vacant gaps, and alerts waiting patients.',
    voice: 'Step three: Assistant Queue and Rescheduling. Reception merges WhatsApp bookings with front-desk walk-ins, shifts delayed slots, and promotes waiting patients automatically.',
    fileName: 'step-3-queue-reschedule.live',
    fileMeta: 'Step 3 · Unified Worklist & Delays',
  },
  {
    label: '4. Consult & Rx',
    name: 'Doctor Cabin, Chat & Silent Rx',
    note: 'Doctor PIN · A4 Letterhead · Doctor Chat',
    path: 'webContents.print({ silent: true })',
    lead: 'Step 4 · Consult & Rx.',
    body: 'Doctor PIN unlocks medical charts, e-prescriptions, internal Doctor Chat, auto Rx PDFs, and silent A4 printing.',
    voice: 'Step four: Doctor Consultation and Silent Rx Print. Four-digit Doctor PINs protect patient charts while prescriptions generate auto-archived PDFs and print silently to clinic stationery.',
    fileName: 'step-4-consult-rx.live',
    fileMeta: 'Step 4 · PIN Chart, Chat & Print',
  },
  {
    label: '5. Inventory & PO',
    name: '5-Stage Pharmacy ERP & FEFO',
    note: 'Shortbook -> PO -> GRN -> FEFO -> Returns',
    path: 'dispense_fefo() · Zero Stockouts',
    lead: 'Step 5 · Inventory & PO.',
    body: 'Prescriptions deduct earliest-expiring FEFO batches atomically while low-stock Shortbook triggers Quick POs & GRNs.',
    voice: 'Step five: Pharmacy Inventory and Procurement. Prescriptions deduct earliest expiring batches automatically, while low-stock Shortbook generates purchase orders, GRN stock-ins, and expiry returns.',
    fileName: 'step-5-inventory-fefo.live',
    fileMeta: 'Step 5 · Shortbook, PO, GRN & Returns',
  },
  {
    label: '6. Logs & Settings',
    name: 'Analytics, Doctors & 9 Settings',
    note: 'Visit Logs · Doctor Roster · App Config',
    path: 'app_config · Saved Per Branch',
    lead: 'Step 6 · Logs & Settings.',
    body: 'Track dashboard KPIs, visit logs, doctor fees & shifts, and configure 9 settings categories per branch live.',
    voice: 'Step six: Visit Logs, Analytics, and Settings. Admins review daily patient telemetry, manage doctor schedules and fees, and customize nine branch settings categories in real time.',
    fileName: 'step-6-logs-settings.live',
    fileMeta: 'Step 6 · Telemetry & Branch Rules',
  },
];

function Icon({ type = 0 }) {
  if (type === 0) {
    return (
      <span className="hs-icon-box">
        <img src="/images/healthsync-logo.png" alt="HealthSync" />
      </span>
    );
  }
  if (type === 1) return <span className="s3">WA</span>;
  if (type === 2) return <span className="s3">QUE</span>;
  if (type === 3) return <span className="s3">RX</span>;
  if (type === 4) return <span className="s3">INV</span>;
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.77 1 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
    </svg>
  );
}

function LineIcon({ kind }) {
  const paths = {
    drive: 'M2 12h20M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11ZM6 16h.01M10 16h.01',
    queue: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
    shield: 'M12 2c3 3 6 3 8 3v8c0 5-4 7.5-8 9-4-1.5-8-4-8-9V5c2 0 5 0 8-3Zm-3 10 2 2 4-4',
    heart: 'M19 14c2-2 3-3 3-5.5A5.5 5.5 0 0 0 12 5 5.5 5.5 0 0 0 2 8.5C2 12 5 14 12 21l7-7ZM3 12h6.5l.5-1 2 4.5 2-7 1.5 3.5H21',
    lock: 'M7 11V7a5 5 0 0 1 9.9-1M5 11h14a2 2 0 0 1 2 2v7H3v-7a2 2 0 0 1 2-2Z',
  };
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d={paths[kind] || paths.queue} />
    </svg>
  );
}

const DELAY_SLOTS = {
  15: '11:00 AM',
  20: '11:05 AM',
  30: '11:15 AM',
  45: '11:30 AM',
  60: '11:45 AM',
};

function StepPreview({
  step,
  delayMins,
  onSelectDelay,
  poSent,
  onSendPo,
  cfg,
  onToggleCfg,
  onCycleSlot,
}) {
  if (step === 0) {
    return (
      <div className="step-card">
        <div className="sc-bar">
          <span className="sc-brand">
            <img src="/images/healthsync-logo.png" alt="HealthSync" />
            <b>Aster Prime · Branch &amp; PIN</b>
          </span>
          <small className="green">RLS Locked</small>
        </div>
        <div className="sc-pin-body">
          <div className="sc-stats">
            <div><small>Clinic</small><b>Aster</b></div>
            <div><small>Branch</small><b>Main</b></div>
            <div><small>Access</small><b>Admin</b></div>
          </div>
          <div className="sc-pin-row">
            <span>Enter 4-Digit Security PIN</span>
            <div className="sc-pin-dots"><i /><i /><i /><i /></div>
          </div>
          <div className="sc-inv-foot">
            <span>Split-Screen Login · ?clinic=aster-prime-clinic</span>
          </div>
        </div>
      </div>
    );
  }

  if (step === 1) {
    return (
      <div className="step-card wa-theme">
        <div className="sc-bar wa">
          <span className="sc-brand">
            <img src="/images/healthsync-logo.png" alt="HealthSync" />
            <b>HealthSync WhatsApp + /ticket</b>
          </span>
          <small>Online</small>
        </div>
        <div className="sc-wa-body">
          <div className="sc-bubble in">Hi, book Dr. Harish for 10:30 AM</div>
          <div className="sc-bubble bot">
            <b>Token #P014 · /ticket Live Pass</b>
            <span>/request prefilled · 24h &amp; 30m Reminders Queued</span>
          </div>
          <div className="sc-wa-tags">
            <span>Double-Book Guard</span>
            <span>Family Safe</span>
          </div>
        </div>
      </div>
    );
  }

  if (step === 2) {
    return (
      <div className="step-card">
        <div className="sc-bar">
          <span className="sc-brand">
            <img src="/images/healthsync-logo.png" alt="HealthSync" />
            <b>Assistant Desk &amp; Queue</b>
          </span>
          <small className="amber">Doctor Delay</small>
        </div>
        <div className="sc-res-body">
          <div className="sc-res-top">
            <span>#P015 Rahul (Walk-in)</span>
            <b>10:45 -&gt; {DELAY_SLOTS[delayMins]}</b>
          </div>
          <div className="sc-delay-chips">
            {[15, 20, 30, 45, 60].map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => onSelectDelay(m)}
                className={delayMins === m ? 'on' : ''}
              >
                +{m}m
              </button>
            ))}
          </div>
          <div className="sc-promote">
            <i>✓</i>
            <span>Promote #P016 into vacant slot &amp; notify on WA</span>
          </div>
        </div>
      </div>
    );
  }

  if (step === 3) {
    return (
      <div className="step-card">
        <div className="sc-bar">
          <span className="sc-brand">
            <img src="/images/healthsync-logo.png" alt="HealthSync" />
            <b>Consultation &amp; Rx Print</b>
          </span>
          <small className="blue">PIN Verified</small>
        </div>
        <div className="sc-list">
          <div className="sc-row active">
            <b>#P014</b>
            <div>
              <span>Ananya Menon (28F)</span>
              <small>Dolo 650mg · A4 Letterhead</small>
            </div>
            <em className="st-go">Print Rx</em>
          </div>
          <div className="sc-row">
            <b>CHAT</b>
            <div>
              <span>Internal Doctor Chat</span>
              <small>Cabin 01 &lt;-&gt; Pharmacy Desk</small>
            </div>
            <em className="st-ok">PDF Sync</em>
          </div>
          <div className="sc-inv-foot">
            <span>Silent Windows Print · Auto Rx PDF Archived</span>
          </div>
        </div>
      </div>
    );
  }

  if (step === 4) {
    return (
      <div className="step-card">
        <div className="sc-bar">
          <span className="sc-brand">
            <img src="/images/healthsync-logo.png" alt="HealthSync" />
            <b>Pharmacy Inventory · FEFO</b>
          </span>
          <small className="green">5-Stage ERP</small>
        </div>
        <div className="sc-list">
          <div className="sc-row">
            <b>B12</b>
            <div>
              <span>Amoxicillin 500mg</span>
              <small>GRN-001 · Exp 08/27</small>
            </div>
            <em className="st-ok">120 Left</em>
          </div>
          <div className={'sc-row ' + (poSent ? 'active' : 'alert')}>
            <b>{poSent ? 'PO' : 'LOW'}</b>
            <div>
              <span>Dolo 650mg Tablet</span>
              <small>{poSent ? 'PO-001 Sent to Apex Pharma' : 'Shortbook -> Quick PO'}</small>
            </div>
            <button type="button" onClick={onSendPo} className={'sc-po-btn ' + (poSent ? 'sent' : '')}>
              {poSent ? 'PO Sent ✓' : '4 Left · PO'}
            </button>
          </div>
          <div className="sc-inv-foot">
            <span>Shortbook · PO · GRN · FEFO Deduct · Expiry Returns</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="step-card">
      <div className="sc-bar">
        <span className="sc-brand">
          <img src="/images/healthsync-logo.png" alt="HealthSync" />
          <b>Logs, Doctors &amp; Settings</b>
        </span>
        <small className="blue">9 Modules</small>
      </div>
      <div className="sc-set-list">
        <button type="button" className="sc-set-row" onClick={() => onToggleCfg('waBot')}>
          <span>WhatsApp Auto-Booking</span>
          <span className={'sc-tog ' + (cfg.waBot ? 'on' : '')}><i /></span>
        </button>
        <button type="button" className="sc-set-row" onClick={() => onToggleCfg('pinLock')}>
          <span>Require Doctor 4-Digit PIN</span>
          <span className={'sc-tog ' + (cfg.pinLock ? 'on' : '')}><i /></span>
        </button>
        <button type="button" className="sc-set-row" onClick={() => onToggleCfg('fefo')}>
          <span>Auto FEFO Stock Deduct</span>
          <span className={'sc-tog ' + (cfg.fefo ? 'on' : '')}><i /></span>
        </button>
        <button type="button" className="sc-set-row slot-row" onClick={onCycleSlot}>
          <span>Visit Logs · Slot Duration</span>
          <em>{cfg.slotMins} mins ↻</em>
        </button>
      </div>
    </div>
  );
}

export default function App() {
  const [active, setActive] = useState(0);
  const [reset, setReset] = useState(0);
  const [time, setTime] = useState(0);
  const [scale, setScale] = useState(1);
  const [indicator, setIndicator] = useState({ x: 6, w: 118 });
  const [voiceOn, setVoiceOn] = useState(false);
  const [userMutedVoice, setUserMutedVoice] = useState(false);
  const [inView, setInView] = useState(false);
  const [paused, setPaused] = useState(false);
  const [delayMins, setDelayMins] = useState(20);
  const [poSent, setPoSent] = useState(false);
  const [cfg, setCfg] = useState({ waBot: true, pinLock: true, fefo: true, slotMins: 15 });

  const panel = useRef(null);
  const tabs = useRef(null);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  useLayoutEffect(() => {
    const ro = new ResizeObserver(([e]) => setScale(e.contentRect.width / 1040));
    ro.observe(panel.current);
    const io = new IntersectionObserver(
      ([entry]) => {
        setInView(entry.isIntersecting);
      },
      { rootMargin: '-15% 0px -15% 0px' }
    );
    io.observe(panel.current);
    return () => {
      ro.disconnect();
      io.disconnect();
    };
  }, []);

  useLayoutEffect(() => {
    const b = tabs.current?.children[active + 1];
    if (b) setIndicator({ x: b.offsetLeft, w: b.offsetWidth });
  }, [active]);

  useEffect(() => {
    let t = 0;
    let prev = performance.now();
    let id;
    setTime(0);
    const dur = voiceOn ? 11000 : 4200;
    const tick = (now) => {
      const box = panel.current?.getBoundingClientRect();
      if (!paused && box && document.visibilityState === 'visible' && box.bottom > innerHeight * 0.15 && box.top < innerHeight * 0.85) {
        t += Math.min(48, now - prev);
        setTime(Math.min(t, dur));
      } else if (paused) {
        setTime(dur);
      }
      prev = now;
      if (!voiceOn && !paused && t >= dur) {
        setActive((a) => (a + 1) % modes.length);
        setReset((r) => r + 1);
        return;
      }
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [reset, voiceOn, paused]);

  useEffect(() => {
    if (!inView) {
      setVoiceOn(false);
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    } else if (!userMutedVoice) {
      setVoiceOn(true);
    }
  }, [inView, userMutedVoice]);

  useEffect(() => {
    if (!inView || !voiceOn || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const speakCurrent = () => {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(modes[active].voice);
      utter.rate = 1.02;
      utter.pitch = 1.0;
      utter.onend = () => {
        if (pausedRef.current) return;
        setActive((a) => (a + 1) % modes.length);
        setReset((r) => r + 1);
      };
      window.speechSynthesis.speak(utter);
    };
    speakCurrent();
    const unlock = () => {
      if (!window.speechSynthesis.speaking) speakCurrent();
    };
    window.addEventListener('pointerdown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.speechSynthesis.cancel();
    };
  }, [inView, voiceOn, active]);

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const pick = (i) => {
    setPaused(false);
    setActive(i);
    setReset((r) => r + 1);
  };

  const toggleVoice = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window && voiceOn) {
      window.speechSynthesis.cancel();
    }
    const next = !voiceOn;
    setPaused(false);
    setUserMutedVoice(!next);
    setVoiceOn(next);
    setReset((r) => r + 1);
  };

  const dur = voiceOn ? 11000 : 4200;
  const u = Math.min(1, Math.max(0, (time - 500) / 1900));
  const progress = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
  const done = paused || time > 2500;
  const mode = modes[active];

  const dynamicPath =
    active === 2
      ? `reschedule(+${delayMins}m -> ${DELAY_SLOTS[delayMins]})`
      : active === 4 && poSent
        ? 'quick_po_created -> PO-2026-0001'
        : active === 5
          ? `waBot:${cfg.waBot} · pin:${cfg.pinLock} · ${cfg.slotMins}m`
          : mode.path;

  return (
    <main>
      <section id="ownership">
        <div className="content">
          <header>
            <div className="badge">
              <span><LineIcon kind="queue" /></span>
              Clinic Operations OS
            </div>
            <h1>One connected flow. Every clinic role.</h1>
            <p>
              Patients book on WhatsApp, assistants manage live queues and delays, doctors consult behind PIN locks, and pharmacy batches sync automatically — <strong>all in one system</strong>.
            </p>
          </header>

          <div className="demo">
            <div className="panel" ref={panel}>
              <div className="panel-actions">
                {paused && (
                  <button
                    type="button"
                    className="voice-toggle"
                    onClick={() => {
                      setPaused(false);
                      setReset((r) => r + 1);
                    }}
                  >
                    <span>Resume Auto</span>
                  </button>
                )}
                <button
                  type="button"
                  className={'voice-toggle ' + (voiceOn ? 'active' : '')}
                  onClick={toggleVoice}
                  aria-pressed={voiceOn}
                  title={voiceOn ? 'Stop voice explanation' : 'Play voice explanation'}
                >
                  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                    {voiceOn ? (
                      <>
                        <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                        <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
                      </>
                    ) : (
                      <line x1="23" y1="9" x2="17" y2="15" />
                    )}
                  </svg>
                  <span>{voiceOn ? 'Voice On' : 'Play Voice'}</span>
                </button>
              </div>

              <div className="scene" style={{ transform: `scale(${scale})` }}>
                <div className="dots" />
                <div className="recording interactive">
                  <div className="thumbnail">
                    <StepPreview
                      step={active}
                      delayMins={delayMins}
                      onSelectDelay={(m) => {
                        setPaused(true);
                        setDelayMins(m);
                      }}
                      poSent={poSent}
                      onSendPo={() => {
                        setPaused(true);
                        setPoSent((v) => !v);
                      }}
                      cfg={cfg}
                      onToggleCfg={(k) => {
                        setPaused(true);
                        setCfg((prev) => ({ ...prev, [k]: !prev[k] }));
                      }}
                      onCycleSlot={() => {
                        setPaused(true);
                        setCfg((prev) => ({
                          ...prev,
                          slotMins: prev.slotMins === 10 ? 15 : prev.slotMins === 15 ? 20 : 10,
                        }));
                      }}
                    />
                    <img className="doc-bubble" src="/images/doctor-presenter.jpg" alt="Doctor presenter" />
                  </div>
                  <div className="file">
                    <div>
                      <b>{mode.fileName}</b>
                      <small>{mode.fileMeta}</small>
                    </div>
                    <Icon />
                  </div>
                </div>

                <svg className="connection" width="1040" height="440">
                  <path d="M408 214H632" stroke="#D5DBE3" strokeWidth="2" strokeDasharray="3 6" />
                  <path
                    d="M408 214H632"
                    stroke="#0EA5E9"
                    strokeWidth="2.5"
                    pathLength="1"
                    strokeDasharray="1"
                    strokeDashoffset={1 - progress}
                  />
                </svg>

                <div className="upload" style={{ opacity: progress > 0 ? 1 : 0 }}>
                  {done ? (
                    <>
                      <span className="check">✓</span>
                      Synced
                    </>
                  ) : (
                    <>
                      <span className="progress-track">
                        <span style={{ width: `${Math.round(progress * 100)}%` }} />
                      </span>
                      {Math.round(progress * 100)}%
                    </>
                  )}
                </div>

                <div className={'destination interactive ' + (done ? 'saved' : '')}>
                  <div className="destination-head">
                    <span className="dest-icon"><Icon type={active} /></span>
                    <div>
                      <b>{mode.name}</b>
                      <small>{mode.note}</small>
                    </div>
                  </div>
                  {active === 5 && (
                    <div className="dest-settings-pills">
                      <button
                        type="button"
                        className={cfg.waBot ? 'on' : ''}
                        onClick={() => {
                          setPaused(true);
                          setCfg((p) => ({ ...p, waBot: !p.waBot }));
                        }}
                      >
                        WA Bot: {cfg.waBot ? 'ON' : 'OFF'}
                      </button>
                      <button
                        type="button"
                        className={cfg.pinLock ? 'on' : ''}
                        onClick={() => {
                          setPaused(true);
                          setCfg((p) => ({ ...p, pinLock: !p.pinLock }));
                        }}
                      >
                        PIN Lock: {cfg.pinLock ? 'ON' : 'OFF'}
                      </button>
                      <button
                        type="button"
                        className={cfg.fefo ? 'on' : ''}
                        onClick={() => {
                          setPaused(true);
                          setCfg((p) => ({ ...p, fefo: !p.fefo }));
                        }}
                      >
                        FEFO: {cfg.fefo ? 'ON' : 'OFF'}
                      </button>
                    </div>
                  )}
                  <div className="destination-path">
                    <code>{dynamicPath}</code>
                    <span style={{ opacity: done ? 1 : 0 }}>✓ Verified</span>
                  </div>
                </div>
              </div>

              <div className="tabs" ref={tabs}>
                <span className="indicator" style={{ left: indicator.x, width: indicator.w }}>
                  <span style={{ width: `${(time / dur) * 100}%` }} />
                </span>
                {modes.map((m, i) => (
                  <button key={m.label} aria-pressed={active === i} onClick={() => pick(i)}>
                    <span className="tab-icon"><Icon type={i} /></span>
                    {m.label}
                  </button>
                ))}
              </div>
            </div>
            <p className="caption" key={reset}>
              <b>{mode.lead}</b> {mode.body}
            </p>
          </div>

          <ul className="features">
            {[
              ['lock', '1. Branch & 4-Digit PIN.', 'Split-screen clinic selection (?clinic=aster-prime-clinic) and 4-digit PIN lock isolate every branch.'],
              ['queue', '2–3. WhatsApp, /ticket & Shift.', 'Self-booking, prefilled /request links, walk-in queue, +15m..+60m shifts, and vacant-gap promotion.'],
              ['heart', '4–5. Consult, Chat & FEFO.', 'Doctor PIN charts, Doctor Chat, calibrated A4 silent Rx, Shortbook POs, GRN intake, and Expiry Returns.'],
              ['drive', '6. Logs, Doctors & 9 Settings.', 'Visit Logs, Doctor Management, and live configuration across all 9 branch settings categories.'],
            ].map(([icon, title, body]) => (
              <li key={title}>
                <span className="feature-icon"><LineIcon kind={icon} /></span>
                <b>{title}</b> {body}
              </li>
            ))}
          </ul>
        </div>
      </section>
    </main>
  );
}
