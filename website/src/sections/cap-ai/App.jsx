"use client";
import React, { useEffect, useRef, useState } from 'react';

const labels = ['Summary', 'Visit Logs', 'Telemetry'];
const durations = [6400, 6200, 6000];
const title = 'Aster Prime OPD · Token #P014';
const summary = 'Ananya Menon booked Dr. Harish Kumar on WhatsApp for 10:30 AM. PIN verified in Cabin 01, Dolo 650mg deducted via FEFO, and calibrated A4 Rx printed in under a minute.';
const chapters = [[0, 'WhatsApp Token #P014 Confirmed'], [6, 'Branch & 4-Digit PIN Verified'], [11, 'Rx Written & Letterhead Printed'], [19, 'FEFO Pharmacy Batch Deducted']];
const lines = [[2, 'WhatsApp self-booking locked 10:30 AM.'], [6, 'Branch Main + Doctor PIN verified cleanly.'], [11, 'Rx items: Dolo 650mg & Amoxicillin 500mg.'], [16, 'Batch B105 deducted atomically in stock.'], [19, 'Visit log archived & follow-up reminder set.']];
const descriptions = [
  ['Live chamber summaries.', 'HealthSync logs every completed consultation, prescribed medicine, and follow-up date automatically in Visit Logs.'],
  ['Timestamped Visit Logs.', 'Trace every patient journey from WhatsApp booking and front-desk arrival to consultation sign-off and pharmacy issue.'],
  ['Chamber & WhatsApp telemetry.', 'Monitor Today’s Patients, Completed Consultations, Waiting Queue, and WhatsApp vs. Walk-in intake analytics live.'],
];
const features = [
  ['zap', 'Dashboard KPI Cards.', 'Track Today’s Patients, Completed Consultations, Waiting in Queue, and live Pharmacy Stock at a glance.'],
  ['pen', 'Patient Intake Overview.', 'Compare daily walk-in registrations against automated WhatsApp bookings per doctor and branch.'],
  ['captions', 'Full Visit Logs Ledger.', 'Search completed consultations by patient name, phone number, token, or visit date in seconds.'],
  ['comment', 'Doctor Delay & Turn Metrics.', 'Track average consultation duration, delay alerts sent, and queue wait-time improvements.'],
  ['bot', 'Branch Analytics Isolation.', 'Filter all analytics and revenue telemetry cleanly across Aster Prime Clinic branches.'],
  ['import', 'Live ?clinic=aster-prime-clinic.', 'Launch directly into Aster Prime Clinic’s split-screen Branch & PIN gateway from desktop or web.'],
];

function Icon({ type = 'scroll' }) {
  const paths = {
    scroll: ['M15 12h-5', 'M15 8h-5', 'M19 17V5a2 2 0 0 0-2-2H4', 'M8 21h12a2 2 0 0 0 2-2v-1a1 1 0 0 0-1-1H11a1 1 0 0 0-1 1v1a2 2 0 1 1-4 0V5a2 2 0 1 0-4 0v2a1 1 0 0 0 1 1h3'],
    Summary: ['M15 12H3', 'M17 18H3', 'M21 6H3'],
    'Visit Logs': ['M10 12h11', 'M10 18h11', 'M10 6h11', 'M4 10h2', 'M4 6h1v4', 'M6 18H4c0-1 2-2 2-3s-1-1.5-2-1'],
    Telemetry: ['M15 12H3', 'M17 18H3', 'M21 6H3'],
    zap: ['M13 2 3 14h8l-1 8 11-12h-8z'],
    pen: ['M12 20h9', 'm16 4 4 4L7 21l-4 1 1-4z', 'm14 6 4 4'],
    captions: ['M7 15h4m4 0h2M7 11h2m4 0h4', 'M5 5h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z'],
    comment: ['M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z'],
    bot: ['M12 8V4H8', 'M6 8h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2z', 'M2 14h2m16 0h2M9 13v2m6-2v2'],
    import: ['M12 3v12', 'm8 11 4 4 4-4', 'M8 5H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-4'],
  };
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {(paths[type] || paths.scroll).map((d, i) => <path d={d} key={i} />)}
    </svg>
  );
}

const clamp = (x) => Math.max(0, Math.min(1, x));
function TypeText({ text, k }) {
  const n = Math.round(text.length * clamp(k));
  return <>{text.slice(0, n)}{n > 0 && n < text.length && <i className="caret" />}</>;
}

function Invoice() {
  return (
    <div className="invoice">
      <div className="chrome">
        <div className="dots"><i /><i /><i /></div>
        <div className="url">healthsync-amber.vercel.app/?clinic=aster-prime-clinic</div>
        <div style={{ width: 46 }} />
      </div>
      <aside>
        <div className="brand"><b>H</b>Aster Prime</div>
        <nav>
          {['Dashboard', 'Doctor Queue', 'Visit Logs', 'Analytics', 'Settings'].map((t) => (
            <div key={t} className={t === 'Visit Logs' ? 'selected' : ''}>{t}</div>
          ))}
        </nav>
      </aside>
      <div className="invoice-main">
        <div className="crumb">Visit Logs <span>/</span> Token #P014</div>
        <h4>Ananya Menon (28F)</h4>
        <span className="draft">Completed</span>
        {[
          ['Doctor', 'Dr. Harish Kumar', 28, 88],
          ['Channel', 'WhatsApp Self-Book', 180, 88],
          ['Branch', 'Aster Prime · Main', 378, 88],
          ['Pharmacy', 'FEFO Batches Deducted', 28, 268],
        ].map(([label, value, left, top]) => (
          <div className="field" style={{ left, top }} key={label}>
            <small>{label}</small>
            <div>{value}</div>
          </div>
        ))}
        <div className="invoice-row table-head"><span>Rx Medicine</span><span>Qty</span><span>Batch</span></div>
        {[['Dolo 650mg Tablet', '10', 'B105'], ['Amoxicillin 500mg', '10', 'A202']].map(([t, q, p], i) => (
          <div className="invoice-row" style={{ top: 172 + i * 33 }} key={t}><span>{t}</span><span>{q}</span><span>{p}</span></div>
        ))}
        <div className="total"><span>Stock</span><b>Synced</b></div>
        <div className="send">View Rx PDF</div>
      </div>
    </div>
  );
}

function Demo() {
  const [scene, setScene] = useState(0), [cycle, setCycle] = useState(0), [time, setTime] = useState(0), [scale, setScale] = useState(1), [playing, setPlaying] = useState(true);
  const root = useRef(), clock = useRef(0), buttons = useRef([]);
  const [pill, setPill] = useState({ x: 0, w: 114 });

  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setScale(e.contentRect.width / 1040));
    ro.observe(root.current);
    const io = new IntersectionObserver(([e]) => setPlaying(e.isIntersecting), { rootMargin: '-15% 0px -15% 0px' });
    io.observe(root.current);
    return () => { ro.disconnect(); io.disconnect(); };
  }, []);

  useEffect(() => { clock.current = 0; setTime(0); }, [scene, cycle]);

  useEffect(() => {
    let frame, previous = performance.now();
    function run(now) {
      const delta = Math.min(48, now - previous);
      previous = now;
      if (playing && !document.hidden) {
        clock.current += delta;
        setTime(clock.current);
        if (clock.current >= durations[scene]) {
          setScene((s) => (s + 1) % 3);
          setCycle((s) => s + 1);
          return;
        }
      }
      frame = requestAnimationFrame(run);
    }
    frame = requestAnimationFrame(run);
    return () => cancelAnimationFrame(frame);
  }, [scene, cycle, playing]);

  useEffect(() => {
    const b = buttons.current[scene];
    if (b) setPill({ x: b.offsetLeft - 6, w: b.offsetWidth });
  }, [scene]);

  const pick = (i) => { setScene(i); setCycle((n) => n + 1); };
  const titleK = (() => { const k = clamp((time - 500) / 800); return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; })();
  const count = Math.min(4, Math.floor(Math.max(0, time - 300) / 280) + 1);
  const seconds = scene === 0 ? 2 + time / 1000 : scene === 1 ? (time > 2600 ? 11 + (time - 2600) / 1000 : 1 + time / 1000) : Math.min(23.5, 1.5 + time / 260);
  const currentChapter = time > 2600 ? 2 : chapters.findLastIndex(([s]) => s <= seconds);
  const currentLine = lines.findLastIndex(([s]) => s <= seconds);
  const titleDisplay = scene === 0 ? (titleK <= 0 ? <span className="muted">OPD Session 2026-12-17 10:30</span> : <TypeText text={title} k={titleK} />) : title;

  return (
    <div className="demo">
      <div className="stage" ref={root}>
        <div className="canvas-space" style={{ aspectRatio: '1040 / 600' }}>
          <div className="canvas" style={{ transform: `scale(${scale})` }} aria-hidden="true">
            <div className="peach">
              <div className="player">
                <header>
                  <img src="/images/healthsync-logo.png" alt="HealthSync" style={{ objectFit: 'contain', background: '#fff', padding: 3 }} />
                  <div>
                    <div className="video-title">{titleDisplay}</div>
                    <div className="byline">Dr. Harish Kumar · Aster Prime Clinic</div>
                  </div>
                </header>
                <div className="screen">
                  <div className="mini-invoice"><Invoice /></div>
                  <img src="/images/doctor-presenter.jpg" alt="Doctor presenter" style={{ position: 'absolute', bottom: '6%', right: '4%', width: '16%', aspectRatio: '1', borderRadius: '50%', objectFit: 'cover', boxShadow: '0 8px 20px #0004' }} />
                  {scene === 1 && <div className="chapter-caption" key={currentChapter}>{chapters[currentChapter]?.[1]}</div>}
                  {scene === 2 && currentLine >= 0 && <div className="subtitles" key={currentLine}><span>{lines[currentLine][1]}</span></div>}
                </div>
                <footer>
                  <div className="timeline">
                    <span className="progress" style={{ width: `${(seconds / 24) * 100}%` }} />
                    {scene === 1 && chapters.slice(1, count).map(([s]) => <i className="tick" key={s} style={{ left: `${(s / 24) * 100}%` }} />)}
                    <i className="knob" style={{ left: `${(seconds / 24) * 100}%` }} />
                  </div>
                  <div className="times"><span>0:{String(Math.floor(seconds)).padStart(2, '0')}</span><span>0:24</span></div>
                </footer>
              </div>

              <div className="sidebar">
                <header>
                  <span className="side-heading"><span className="cap-icon"><i /></span>{labels[scene]}</span>
                  <span className={(scene === 0 && time < 4800) || (scene === 1 && count < 4) ? 'writing' : 'ready'}>
                    {scene === 0 ? (time < 4800 ? 'Syncing' : 'Logged') : scene === 1 ? (count < 4 ? 'Loading' : '4 steps') : 'Live KPIs'}
                  </span>
                </header>
                <div className="side-body" key={`${scene}-${cycle}`}>
                  {scene === 0 ? (
                    <div className="summary">
                      <small>Visit Record</small>
                      <div className="summary-title"><TypeText text={title} k={titleK} /></div>
                      <small>Consultation Summary</small>
                      <p><TypeText text={summary} k={(time - 1400) / 3400} /></p>
                    </div>
                  ) : scene === 1 ? (
                    <div className="chapters">
                      {chapters.slice(0, count).map(([s, t], i) => (
                        <div className={'chapter ' + (i === currentChapter ? 'active' : '')} key={s}>
                          <time>0:{String(s).padStart(2, '0')}</time>
                          <span>{t}</span>
                          {i === 2 && time > 2450 && time < 2970 && (
                            <i className="ripple" style={{ transform: `translate(-50%,-50%) scale(${0.5 + (time - 2450) / 520})`, opacity: 1 - (time - 2450) / 520 }} />
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="transcript">
                      {lines.map(([s, t], i) => (
                        <div className={'line ' + (i === currentLine ? 'active' : '')} key={s}>
                          <time>0:{String(s).padStart(2, '0')}</time>
                          <span>{t}</span>
                        </div>
                      ))}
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
            <div className="badge"><span><Icon /></span>Visit Logs &amp; Telemetry</div>
            <h1>Every patient visit, logged &amp; tracked</h1>
            <p>
              Patient intake, WhatsApp vs. walk-in analytics, Doctor PIN audits, and pharmacy deductions are logged per branch — so <em>nothing slips through the front desk</em>.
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
