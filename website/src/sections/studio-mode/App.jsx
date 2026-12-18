"use client";
import React, { useEffect, useRef, useState } from 'react';

const sceneData = [
  ['Queue', 6800, 'One-click consultation.', 'Aster Prime doctors click Consult directly from their queue with auto-focus on vitals, diagnostics, and Rx sign-off.'],
  ['Layouts', 9200, 'Role-focused cabin views.', 'Switch seamlessly between Full Chart, Split Queue + Rx, Waiting Roster, and Silent Rx Print view.'],
  ['Rx Notes', 8250, 'Structured e-Prescriptions.', 'Prescribe medicines with automatic dosage schedules (1-0-1), clinical notes, and next-visit follow-up reminders.'],
  ['PIN Lock', 7200, 'Doctor PIN privacy.', 'Protect sensitive patient phone numbers and clinical history behind a 4-digit Doctor PIN with configurable auto-lock.'],
  ['Themes', 8000, 'Multi-branch workspaces.', 'Run Indiranagar, Koramangala, and Main Branch workstations cleanly with ?clinic=aster-prime-clinic isolation.'],
];

const backgrounds = [
  { backgroundImage: 'url("https://assets.21st.dev/42nd/studio/1854a15c804f63ab61c22812a099ca4dd0a642cb4436ab9c39789467e9ab9865/assets/rome.webp")' },
  { backgroundImage: 'url("https://assets.21st.dev/42nd/studio/1854a15c804f63ab61c22812a099ca4dd0a642cb4436ab9c39789467e9ab9865/assets/santorini.webp")' },
  { background: 'linear-gradient(135deg,#C3DCF8 0%,#DACBF9 55%,#F6D9EC 100%)' },
  { background: '#1C1D21' },
  { backgroundImage: 'url("https://assets.21st.dev/42nd/studio/1854a15c804f63ab61c22812a099ca4dd0a642cb4436ab9c39789467e9ab9865/assets/monaco.webp")' },
];
const layoutNames = ['Queue & Chart', 'Split Rx View', 'Doctor Only', 'Full Chart'];
const layouts = [[[40, 40, 664, 385, 10], [548, 269, 164, 164, 82]], [[28, 92, 432, 281, 10], [476, 92, 240, 281, 14]], [[28, 92, 432, 281, 10], [0, 0, 744, 465, 0]], [[40, 40, 664, 385, 10], [624, 345, 80, 80, 40]]];
const clamp = (x) => Math.max(0, Math.min(1, x));
const smooth = (x) => { x = clamp(x); return x * x * x * (10 - 15 * x + 6 * x * x); };
const mix = (a, b, t) => a + (b - a) * t;
const ease = (t, a, b) => smooth((t - a) / (b - a));

function Icon({ name }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {name === 'Queue' ? <><circle cx="10.5" cy="10.5" r="7.5" /><path d="m16 16 5 5M7.5 10.5h6m-3-3v6" /></>
        : name === 'Layouts' ? <><rect x="2" y="6" width="14" height="12" rx="2" /><path d="m16 10 6-3v10l-6-3" /></>
        : name === 'Rx Notes' ? <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M7 10h2m4 0h4M7 14h6m3 0h1" /></>
        : name === 'PIN Lock' ? <><path d="m3 3 18 18M9 5c6-2 11 3 13 7l-3 4M15 19C9 21 4 16 2 12l4-5" /><path d="M9 9a4 4 0 0 0 6 6" /></>
        : name === 'Themes' ? <><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="9" cy="9" r="2" /><path d="m6 21 10-10 5 5" /></>
        : name === 'text' ? <path d="M4 7V4h16v3M12 4v16m-4 0h8" />
        : name === 'cursor' ? <path d="m4 3 16 7-7 2-2 8Z" />
        : name === 'rotate' ? <><ellipse cx="12" cy="12" rx="10" ry="5" /><path d="M16 4C7-5 3 23 12 22m4-8 4 2-2 4" /></>
        : name === 'scissors' ? <><circle cx="6" cy="6" r="3" /><circle cx="6" cy="18" r="3" /><path d="m8 8 12 12M8 16 20 4" /></>
        : name === 'download' ? <path d="M12 3v12m-5-5 5 5 5-5M3 15v6h18v-6" />
        : name === 'user' ? <><circle cx="12" cy="8" r="5" /><path d="M4 22c0-10 16-10 16 0" /></>
        : name === 'layers' ? <><path d="m2 7 10-5 10 5-10 5Zm0 5 10 5 10-5M2 17l10 5 10-5" /></>
        : name === 'crop' ? <path d="M6 2v14a2 2 0 0 0 2 2h14M2 6h14a2 2 0 0 1 2 2v14" />
        : name === 'clap' ? <><path fill="currentColor" stroke="none" d="M2 10h20v11H2zm-1-5L20 0l2 6-19 5z" /><path stroke="#8b5cf6" d="m6 3 4 5m4-7 4 5" /></>
        : <><path d="M12 22C-2 22-2 2 12 2c11 0 15 14 5 14h-3c-5 0 4 6-2 6Z" /><circle cx="8" cy="7" r="1" /><circle cx="15" cy="6" r="1" /><circle cx="6" cy="13" r="1" /><circle cx="18" cy="10" r="1" /></>}
    </svg>
  );
}

function LayoutIcon({ i }) {
  return (
    <svg viewBox="0 0 24 18" aria-hidden="true">
      <rect x="1" y="1" width="22" height="16" rx="3" fill="none" stroke="currentColor" strokeWidth="1.5" />
      {i === 0 ? <><rect x="4" y="4" width="11" height="8" rx="1" fill="currentColor" opacity=".35" /><circle cx="17.5" cy="12.5" r="2.6" fill="currentColor" /></>
        : i === 1 ? <><rect x="3.5" y="5" width="9" height="8" rx="1" fill="currentColor" opacity=".35" /><rect x="14" y="5" width="6.5" height="8" rx="1.2" fill="currentColor" /></>
        : i === 2 ? <circle cx="12" cy="8" r="4" fill="currentColor" />
        : <rect x="4" y="4" width="16" height="10" rx="1" fill="currentColor" opacity=".35" />}
    </svg>
  );
}

function Invoice({ sent = false, press = false, blur = 0 }) {
  return (
    <div className="invoice">
      <div className="chrome">
        <div className="dots"><i /><i /><i /></div>
        <div className="url">healthsync-amber.vercel.app/?clinic=aster-prime-clinic</div>
        <span className="balance" />
      </div>
      <aside>
        <div className="ledger"><b>H</b>Aster Prime</div>
        <nav>
          {['Dashboard', 'Assistant', 'Doctor Queue', 'Consultation', 'Pharmacy'].map((n) => (
            <div key={n} className={n === 'Consultation' ? 'chosen' : ''}>{n}</div>
          ))}
        </nav>
      </aside>
      <div className="invoice-body">
        <div className="breadcrumb">Aster Prime <span>/</span> Token #P014</div>
        <h3>Ananya Menon (28F)</h3>
        <div className="draft">{sent ? 'Printed' : 'Consulting'}</div>
        {[
          ['Doctor', 'Dr. Harish Kumar', 28, 88],
          ['Phone', '+91 98470 11310', 180, 88],
          ['Source', 'WhatsApp · 10:30 AM', 378, 88],
          ['Stock Sync', 'FEFO Batch Deducted', 28, 268],
        ].map(([label, value, left, top]) => (
          <div key={label} className="field" style={{ left, top }}>
            <label>{label}</label>
            <div style={label === 'Phone' ? { filter: `blur(${blur}px)` } : {}}>{value}</div>
          </div>
        ))}
        <div className="table-head"><span>Rx Medicine</span><span>Qty</span><span>Batch</span></div>
        {[['Dolo 650mg (1-0-1)', '10', 'B105 · 11/27'], ['Amoxicillin 500mg', '10', 'A202 · 08/27']].map(([s, q, p], i) => (
          <div className="table-row" key={s} style={{ top: 172 + i * 33 }}><span>{s}</span><span>{q}</span><span>{p}</span></div>
        ))}
        <div className="total"><span>FEFO</span><strong>Synced</strong></div>
        <div className={'send ' + (sent ? 'sent' : '')} style={{ transform: `scale(${press ? 0.95 : 1})` }}>{sent ? 'Rx Printed ✓' : 'Complete & Print'}</div>
      </div>
    </div>
  );
}

function Presenter({ style }) {
  return (
    <div className="presenter" style={style}>
      <img src="/images/doctor-presenter.jpg" alt="Doctor presenter" style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: '50% 25%' }} />
    </div>
  );
}

function Pointer({ x, y, size = 24, opacity = 1 }) {
  return (
    <svg className="fake-pointer" viewBox="0 0 24 24" style={{ left: x - size / 6, top: y - size * 0.1375, width: size, height: size, opacity }}>
      <path d="m4 3 1 17 4-5 4 7 3-1.5-4-7 7-1Z" fill="#111" stroke="white" strokeWidth="1.4" />
    </svg>
  );
}

function springTrack(target, duration, params) {
  let pos = target(0), vel = pos.map(() => 0), frames = [pos.slice()];
  for (let ms = 1; ms <= duration; ms++) {
    let goal = target(ms);
    pos = pos.map((p, i) => {
      vel[i] += (-params[0] * (p - goal[i]) - params[2] * vel[i]) / params[1] / 1000;
      return p + vel[i] / 1000;
    });
    if (ms % 4 === 0) frames.push(pos.slice());
  }
  return (t) => {
    t = Math.max(0, Math.min(duration, t));
    let index = Math.min(frames.length - 2, Math.floor(t / 4)), f = t / 4 - index;
    return frames[index].map((p, i) => mix(p, frames[index + 1][i], f));
  };
}

const cursorPath = (t) => {
  let stops = [[0, 318, 214, 250], [1150, 596, 379, 900], [2900, 606, 292, 1700], [5700, 318, 214, 0]];
  let prev = stops[0];
  for (let n of stops.slice(1)) {
    if (t < n[0]) {
      let k = ease(t, prev[0] + prev[3], n[0]);
      return [mix(prev[1], n[1], k), mix(prev[2], n[2], k)];
    }
    prev = n;
  }
  return prev.slice(1, 3);
};

const cursorAt = springTrack(cursorPath, 6800, [470, 3, 70]);
let lastFocus = [0.5, 0.5];
const zoomAt = springTrack((t) => {
  if (t >= 1050 && t <= 3850) {
    lastFocus = cursorAt(t).map((v, i) => clamp((v / [680, 425][i] - 0.25) / 0.5001));
    return [1.5, ...lastFocus];
  }
  return [1, ...lastFocus];
}, 6800, [200, 2.25, 40]);

const rectStyle = ([left, top, width, height, borderRadius]) => ({ left, top, width, height, borderRadius });
function fit(pad) {
  let scale = Math.min((744 - pad * 2) / 680, (465 - pad * 2) / 425);
  return { left: (744 - 680 * scale) / 2, top: (465 - 425 * scale) / 2, width: 680 * scale, height: 425 * scale, scale };
}

function Screen({ frame, scale, children, sent, press, blur, animated = false }) {
  const { scale: unused, ...frameStyle } = frame;
  return (
    <div className={'screen ' + (animated ? 'layout-transition' : '')} style={frameStyle}>
      <div style={{ width: 680, height: 425, transform: `scale(${scale})`, transformOrigin: 'top left', transition: animated ? 'transform 650ms cubic-bezier(.65,0,.35,1)' : undefined }}>
        <Invoice sent={sent} press={press} blur={blur} />
      </div>
      {children}
    </div>
  );
}

const captionLines = ['Checking Token #P014.', 'Vitals normal, prescribing Dolo 650', 'and Amoxicillin 500mg.', 'Completing & printing Rx.'];
let captionClock = 400;
const words = captionLines.map((line) => {
  let w = line.split(' ').map((word) => {
    let start = captionClock;
    captionClock += 300;
    return { word, start };
  });
  captionClock += 350;
  return w;
});
sceneData[2][1] = words.at(-1).at(-1).start + 1600;

function Scene({ scene, t, pick }) {
  let pad = 44, zoom = 1, frame, scale, layout = 0, background = 0, blurMode = 0;
  if (scene === 0) {
    let f = fit(44), [z, x, y] = zoomAt(t);
    zoom = Math.max(1, z);
    scale = f.scale * zoom;
    frame = { left: f.left + x * (1 - zoom) * f.width, top: f.top + y * (1 - zoom) * f.height, width: f.width * zoom, height: f.height * zoom, borderRadius: 10 };
  }
  if (scene === 1) {
    layout = pick ?? Math.min(3, Math.floor(t / 2300));
    frame = { ...rectStyle(layouts[layout][0]), opacity: layout === 2 ? 0 : 1 };
    scale = layouts[layout][0][2] / 680;
  }
  if (scene === 2 || scene === 3) {
    pad = scene === 2 ? 40 : 28;
    let f = fit(pad);
    scale = f.scale;
    frame = { ...f, borderRadius: 10 };
    blurMode = t < 3200 ? 0 : t < 5200 ? 1 : 2;
  }
  if (scene === 4) {
    let k = pick === null ? ease(t, 600, 1700) : 1;
    pad = 48 * k;
    background = pick ?? (t < 1900 ? 0 : Math.min(4, Math.floor((t - 1900) / 1300) + 1));
    let f = fit(pad);
    scale = f.scale;
    frame = { ...f, borderRadius: 12 * k, boxShadow: `0 ${18 * k}px ${44 * k}px -16px rgba(0,0,0,${0.45 * k})` };
  }
  let wallpaper = '/images/clinic-desktop-bg.jpg';
  let f = fit(28), area = { left: f.left + 320 * f.scale, top: f.top + 134 * f.scale, width: 172 * f.scale, height: 32 * f.scale };
  let line = words[Math.max(0, words.findLastIndex((line) => line[0].start <= t))];

  return (
    <div className="recording" key={scene}>
      {scene === 4 ? backgrounds.map((bg, i) => <div key={i} className="wallpaper bg-transition" style={{ ...bg, opacity: background === i ? 1 : 0 }} />) : <img className="wallpaper" src={wallpaper} alt="" />}
      <Screen frame={frame} scale={scale} sent={scene === 0 && t > 1480} press={scene === 0 && t > 1350 && t < 1480} blur={scene === 3 && blurMode === 0 ? 7 * ease(t, 1400, 1900) : 0} animated={scene === 1} />
      {scene === 0 && <><Pointer x={frame.left + cursorAt(t)[0] * scale} y={frame.top + cursorAt(t)[1] * scale} size={22 * zoom} /><div className="scene-label" style={{ opacity: zoom > 1.03 ? 1 : 0 }}>Auto focus {zoom.toFixed(1)}x</div></>}
      {scene === 1 && <><Presenter style={{ ...rectStyle(layouts[layout][1]), opacity: layout === 3 ? 0 : 1 }} /><div className="scene-label" key={layout}>{layoutNames[layout]}</div></>}
      {scene === 2 && <><Presenter style={{ right: 56, top: 56, width: 112, height: 112, borderRadius: 56 }} /><div className="captions"><div key={line[0].start}>{line.filter((w) => t >= w.start).map((w) => <span key={w.start} style={{ opacity: clamp((t - w.start) / 250), transform: `translateY(${(1 - clamp((t - w.start) / 250)) * 4}px) scale(${1 + 0.12 * Math.sin(clamp((t - w.start) / 250) * Math.PI)})` }}>{w.word}</span>)}</div></div></>}
      {scene === 3 && <>{blurMode === 1 && <div className="pixelate" style={area}>{Array.from({ length: 150 }, (_, i) => <i key={i} style={{ background: ['#C9CDD4', '#E3E6EA', '#AEB3BC', '#D6D9DE', '#9CA2AC'][(Math.imul(2654435761, i) >>> 0) % 97 % 5] }} />)}</div>}{blurMode === 2 && <div className="highlight" style={area} />}<div className="privacy-box" style={{ ...area, width: area.width * ease(t, 500, 1400) }} /><div className="privacy-toolbar" style={{ left: area.left + area.width / 2, top: area.top + area.height + 12, opacity: t >= 1400 ? 1 : 0 }}>{['PIN Mask', 'Redact', 'Highlight'].map((name, i) => <span className={blurMode === i ? 'on' : ''} key={name}>{name}</span>)}</div><Pointer x={mix(mix(area.left, area.left + area.width, ease(t, 400, 1400)), area.left + area.width + 60, ease(t, 1600, 2400))} y={mix(mix(area.top, area.top + area.height, ease(t, 400, 1400)), area.top + area.height + 90, ease(t, 1600, 2400))} opacity={1 - ease(t, 1600, 2400)} /></>}
    </div>
  );
}

const features = [
  ['text', 'Vitals & Chief Complaints.', 'Log temperature, BP, diagnosis notes, and follow-up dates directly inside the consultation chart.'],
  ['cursor', 'Instant Doctor Filters.', 'Filter the live queue by individual doctor, waiting status, or WhatsApp vs. walk-in source.'],
  ['rotate', 'Smart Reschedule Modal.', 'Shift delayed appointments (+15m to +60m), reassign doctors, or promote waiting patients in seconds.'],
  ['palette', 'Multi-Branch Branding.', 'Switch branches across Aster Prime Clinic with branch-specific headers, addresses, and doctor rosters.'],
  ['scissors', 'Silent Rx & Token Print.', 'Print calibrated A4 prescriptions and thermal queue tokens from Windows Desktop with zero pop-ups.'],
  ['download', 'Auto Rx PDF Archival.', 'Every signed consultation generates and uploads a custom Rx PDF straight to the patient visit log.'],
  ['user', '4-Digit Doctor PIN Lock.', 'Verify doctor identity before unlocking clinical medical charts, with configurable auto-lock timers.'],
  ['layers', 'Atomic FEFO Stock Deduct.', 'Earliest-expiring pharmacy batches are deducted atomically as each prescription is signed off.'],
  ['crop', 'Role-Based CLMS Access.', 'Dedicated interfaces for Admin, Assistant Desk, and Doctor workspaces across desktop and web.'],
];

function Demo() {
  let [scene, setScene] = useState(0), [t, setT] = useState(0), [pick, setPick] = useState(null), [scale, setScale] = useState(1), [visible, setVisible] = useState(true);
  const ref = useRef(), elapsed = useRef(0), manual = useRef(null), tabs = useRef([]), [indicator, setIndicator] = useState({ left: 6, width: 88 });

  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setScale(e.contentRect.width / 1040));
    ro.observe(ref.current);
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { rootMargin: '-15% 0px -15% 0px' });
    io.observe(ref.current);
    return () => { ro.disconnect(); io.disconnect(); };
  }, []);

  useEffect(() => {
    let id, last = performance.now();
    const tick = (now) => {
      let dt = Math.max(0, Math.min(now - last, 50));
      last = now;
      if (visible && document.visibilityState === 'visible') {
        if (manual.current !== null) {
          if (now - manual.current > 8000) {
            manual.current = null;
            setPick(null);
          }
        } else {
          elapsed.current += dt;
          if (elapsed.current >= sceneData[scene][1]) {
            elapsed.current = 0;
            setScene((scene + 1) % 5);
            setPick(null);
          }
          setT(elapsed.current);
        }
      }
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [scene, visible]);

  useEffect(() => {
    const e = tabs.current[scene];
    if (e) setIndicator({ left: e.offsetLeft, width: e.offsetWidth });
  }, [scene, scale]);

  const select = (s) => { elapsed.current = 0; setT(0); manual.current = null; setPick(null); setScene(s); };
  const choose = (i) => { setPick(i); manual.current = performance.now(); };
  let active = pick ?? (scene === 1 ? Math.min(3, Math.floor(t / 2300)) : t < 1900 ? 0 : Math.min(4, Math.floor((t - 1900) / 1300) + 1));

  return (
    <div className="demo" ref={ref}>
      <div className="stage">
        <div className="canvas">
          <div className="design" style={{ transform: `scale(${scale})` }}>
            <Scene scene={scene} t={t} pick={pick} />
          </div>
        </div>
        {(scene === 1 || scene === 4) && (
          <div className={'picker ' + (scene === 4 ? 'swatches' : '')} key={scene}>
            {(scene === 1 ? layoutNames : ['Main Branch', 'Indiranagar', 'Koramangala', 'Dark Slate', 'HSR Clinic']).map((name, i) => (
              <button key={name} aria-label={name} title={name} aria-pressed={active === i} onClick={() => choose(i)}>
                {scene === 1 ? <LayoutIcon i={i} /> : <span className="swatch" style={backgrounds[i]} />}
                <span className="tooltip">{name}</span>
              </button>
            ))}
          </div>
        )}
        <div className="tabs">
          <span className="indicator" style={indicator}><span style={{ width: `${(t / sceneData[scene][1]) * 100}%` }} /></span>
          {sceneData.map((s, i) => (
            <button key={s[0]} ref={(el) => (tabs.current[i] = el)} onClick={() => select(i)} aria-pressed={i === scene}>
              <Icon name={s[0]} />
              {s[0]}
            </button>
          ))}
        </div>
      </div>
      <p className="description" key={scene}>
        <strong>{sceneData[scene][2]}</strong> {sceneData[scene][3]}
      </p>
    </div>
  );
}

export default function App() {
  return (
    <section id="studio">
      <div className="content">
        <header>
          <div className="badge"><span><Icon name="clap" /></span>Doctor Cabin &amp; Rx</div>
          <h1>Consult, prescribe, and deduct stock in one flow</h1>
          <p>
            <em>Aster Prime Cabin Mode</em> puts queue filters, 4-digit Doctor PIN locks, structured Rx writing, and <em>atomic FEFO pharmacy sync</em> in a single distraction-free view.
          </p>
        </header>
        <Demo />
        <ul className="features">
          {features.map(([icon, title, body]) => (
            <li key={title}>
              <div className="feature-icon"><Icon name={icon} /></div>
              <h2>{title}</h2> {body}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
