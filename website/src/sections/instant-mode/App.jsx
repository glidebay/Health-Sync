"use client";
import React, { useEffect, useRef, useState } from 'react';
import ClmsConsultPreview from './ClmsConsultPreview';
import WhatsAppBotPreview from './WhatsAppBotPreview';
const titles = ['Booking', 'WhatsApp Bot', 'Consult'];
const leads = ['Interactive WhatsApp flow.', 'Booked in seconds on WhatsApp.', 'Doctor consultation & FEFO pharmacy.'];
const descriptions = ['Patients reply "Hi" on WhatsApp to pick a doctor, date, Morning/Afternoon/Evening window, and open slot.', 'Double-booking guards, leave/break checks, and atomic queue tokens confirm Token #P014 right inside WhatsApp.', 'PIN-locked doctors write prescriptions, trigger silent A4 letterhead Rx prints, and deduct pharmacy batches atomically with FEFO & Shortbook PO alerts.'];
const durations = [5200, 26000, 14000];
const ease = (t, a, b) => { let k = Math.max(0, Math.min(1, (t - a) / (b - a))); return k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2 };
function Icon({ kind = 0 }) { const paths = ['M5 4H3v4m0 8v4h4m5-16h4m4 0h1v4M12 12l9 4-5 2-2 5z', 'M2 10v4m4-8v12m4-15v18m4-13v8m4-11v14m4-9v4', 'M6 11V7a6 6 0 0 1 12 0v4M4 11h16v11H4z', 'M5 20v-6m7 6V4m7 16V9', 'M2 12h20M12 2a16 16 0 0 0 0 20 16 16 0 0 0 0-20', 'm8 6-6 6 6 6m8-12 6 6-6 6']; return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{kind === 4 && <circle cx="12" cy="12" r="10" />}<path d={paths[kind]} /></svg> }
function TabIcon({ i }) { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">{i === 0 ? <><circle cx="12" cy="12" r="2" /><path d="M8 8a6 6 0 0 0 0 8m8-8a6 6 0 0 1 0 8M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14" /></> : i === 1 ? <><path d="M9 7H7a5 5 0 0 0 0 10h2m6-10h2a5 5 0 0 1 0 10h-2M8 12h8" /></> : <><rect x="2" y="3" width="20" height="14" rx="2" /><path d="m10 7 5 3-5 3zM12 17v4m-4 0h8" /></>}</svg> }
function Chrome({ url = 'healthsync.in', small = false }) { return <div className={'chrome ' + (small ? 'small' : '')}><div className="dots"><i /><i /><i /></div><div className="url">{url}</div></div> }
function PlayIcon({ paused }) { return paused ? <svg viewBox="0 0 24 24" width="13" height="13" fill="currentColor" stroke="none"><polygon points="6 4 20 12 6 20 6 4" /></svg> : <svg viewBox="0 0 24 24" width="13" height="13" fill="currentColor" stroke="none"><rect x="6" y="4" width="4" height="16" rx="1" /><rect x="14" y="4" width="4" height="16" rx="1" /></svg> }
function SoundIcon({ on }) { return <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />{on ? <><path d="M15.54 8.46a5 5 0 0 1 0 7.07" /><path d="M19.07 4.93a10 10 0 0 1 0 14.14" /></> : <><line x1="23" y1="9" x2="17" y2="15" /><line x1="17" y1="9" x2="23" y2="15" /></>}</svg> }
function Invoice({ muted = true, paused = false, videoRef }) {
    const innerRef = useRef(null);
    const ref = videoRef || innerRef;
    useEffect(() => {
        const el = ref.current;
        if (!el) return;
        if (paused) el.pause();
        else el.play().catch(() => { });
    }, [paused, ref]);
    return <div className="invoice"><Chrome url="healthsync.in" /><div className="invoice-video"><video ref={ref} autoPlay loop muted={muted} playsInline src="/gateway-video.mp4" /></div></div>;
}
function Presenter({ style, paused = false }) { return <div className={'presenter' + (paused ? ' paused' : '')} style={style}><img className="presenter-base" src="/images/doctor-presenter.jpg" alt="Doctor presenter" /><img className="presenter-talk" src="/images/doctor-presenter-speaking.jpg" alt="" aria-hidden="true" /><img className="presenter-oh" src="/images/doctor-presenter-oh.jpg" alt="" aria-hidden="true" /></div> }
function Thumbnail({ scale = .27, paused = false }) { return <div className="thumbnail"><div className="thumb-invoice" style={{ transform: `translate(-50%,-50%) scale(${scale})` }}><Invoice muted paused={paused} /></div><Presenter paused={paused} style={{ right: '5%', bottom: '7%', width: '14%', aspectRatio: '1' }} /></div> }
function Cursor({ x, y }) { return <svg className="cursor" style={{ transform: `translate(${x}px,${y}px)` }} width="17" height="24" viewBox="0 0 17 24"><path d="M3 2v17l4-4 3 7 3-1-3-7h6z" stroke="white" strokeWidth="2" fill="black" /></svg> }
function Toolbar({ elapsed, style, paused, soundOn, onTogglePause, onToggleSound, onRestart }) { return <div className="toolbar" style={style}><span className="record-stop"><svg viewBox="0 0 20 20"><circle cx="10" cy="10" r="8" /><rect x="7" y="7" width="6" height="6" rx="1" fill="currentColor" stroke="none" /></svg><span>0:{String(elapsed).padStart(2, '0')}</span></span><span className="tool-icons"><button type="button" className={'tool-btn' + (soundOn ? ' active' : '')} onClick={onToggleSound} title={soundOn ? 'Mute sound' : 'Unmute sound'} aria-label={soundOn ? 'Mute sound' : 'Unmute sound'}><svg viewBox="0 0 20 20"><rect x="7" y="2" width="6" height="11" rx="3" /><path d="M4 9a6 6 0 0 0 12 0m-6 6v3m-3 0h6" /></svg></button><button type="button" className={'tool-btn' + (paused ? ' active' : '')} onClick={onTogglePause} title={paused ? 'Resume video' : 'Pause video'} aria-label={paused ? 'Resume video' : 'Pause video'}><svg viewBox="0 0 20 20"><circle cx="10" cy="10" r="8" />{paused ? <polygon points="8,7 14,10 8,13" fill="currentColor" stroke="none" /> : <path d="M8 7v6m4-6v6" />}</svg></button><button type="button" className="tool-btn" onClick={onRestart} title="Restart video" aria-label="Restart video"><svg viewBox="0 0 20 20"><path d="M4 7a7 7 0 1 1 0 6M4 3v4h4" /></svg></button><svg viewBox="0 0 20 20"><path d="M4 5h12M7 5V3h6v2M6 5v12h8V5M9 8v6m3-6v6" /></svg></span></div> }

function Record({ t, inView, soundOn, userMuted, videoPaused, onToggleSound, onTogglePause, onRestart, onAutoUnmuted, onSoundBlocked }) {
    const videoRef = useRef(null);
    const autoUnmutedRef = useRef(onAutoUnmuted);
    const blockedRef = useRef(onSoundBlocked);
    autoUnmutedRef.current = onAutoUnmuted;
    blockedRef.current = onSoundBlocked;
    useEffect(() => {
        const el = videoRef.current;
        if (!el) return;
        if (!inView || videoPaused) {
            el.muted = true;
            el.pause();
            return;
        }
        if (soundOn || !userMuted) {
            el.muted = false;
            el.volume = 1;
            el.play().then(() => {
                if (!soundOn) autoUnmutedRef.current?.();
            }).catch(() => {
                el.muted = true;
                blockedRef.current?.();
                el.play().catch(() => { });
            });
        } else {
            el.muted = true;
            el.play().catch(() => { });
        }
    }, [inView, soundOn, userMuted, videoPaused]);
    useEffect(() => {
        if (!inView || videoPaused || soundOn || userMuted) return;
        const unlock = () => {
            const el = videoRef.current;
            if (!el) return;
            el.muted = false;
            el.volume = 1;
            el.play().then(() => autoUnmutedRef.current?.()).catch(() => { });
        };
        window.addEventListener('pointerdown', unlock, { once: true });
        window.addEventListener('keydown', unlock, { once: true });
        return () => {
            window.removeEventListener('pointerdown', unlock);
            window.removeEventListener('keydown', unlock);
        };
    }, [inView, videoPaused, soundOn, userMuted]);
    const handleToggleSound = (e) => {
        e.stopPropagation();
        const next = !soundOn;
        const el = videoRef.current;
        if (el) {
            el.muted = !next;
            if (next && !videoPaused) {
                el.volume = 1;
                el.play().catch(() => { });
            }
        }
        onToggleSound?.(next);
    };
    const handleTogglePause = (e) => {
        e.stopPropagation();
        const nextPaused = !videoPaused;
        const el = videoRef.current;
        if (el) {
            if (nextPaused) el.pause();
            else {
                el.muted = !soundOn;
                if (soundOn) el.volume = 1;
                el.play().catch(() => { });
            }
        }
        onTogglePause?.(nextPaused);
    };
    const handleRestart = (e) => {
        e.stopPropagation();
        const el = videoRef.current;
        if (el) {
            el.currentTime = 0;
            el.muted = !soundOn;
            if (soundOn) el.volume = 1;
            el.play().catch(() => { });
        }
        onRestart?.();
    };
    const s = Math.floor((8000 + t) / 2000), k = ease(t, 300, 1800), j = ease(t, 2600, 4200);
    return <><div className={'record-invoice' + (videoPaused ? ' paused' : '')} onClick={handleTogglePause} title={videoPaused ? 'Play video' : 'Pause video'}><Invoice muted={!soundOn} paused={videoPaused} videoRef={videoRef} />{videoPaused && <div className="video-paused-badge" aria-hidden="true"><PlayIcon paused={true} /><span>Paused · Click to resume</span></div>}<div className="video-controls" onClick={(e) => e.stopPropagation()}><button type="button" className={'sound-pill ' + (videoPaused ? 'on' : 'off')} onClick={handleTogglePause} aria-pressed={videoPaused}><PlayIcon paused={videoPaused} /><span>{videoPaused ? 'Play' : 'Pause'}</span></button><button type="button" className={'sound-pill ' + (soundOn ? 'on' : 'off')} onClick={handleToggleSound} aria-pressed={soundOn}><SoundIcon on={soundOn} /><span>{soundOn ? 'Sound On' : 'Click for Sound'}</span></button></div></div><div className="live-card"><div className="live-head"><span className="cap-ring" /> healthsync.in/q/p014 <span className="live"><i />Live</span></div><div className="live-thumb"><Thumbnail paused={videoPaused} /><span className="stamp">0:{String(s * 2).padStart(2, '0')}</span></div><div className="chunks">{Array.from({ length: 10 }, (_, i) => <i key={i} style={{ background: i < s ? '#3B82F6' : i === s ? '#BFDBFE' : '#EEF1F5' }} />)}</div><div className="live-footer"><b>Token #P014</b> · Live queue</div></div><Presenter paused={videoPaused} style={{ left: 28, bottom: 28, width: 112, height: 112 }} /><Toolbar elapsed={Math.floor((8000 + t) / 1000)} style={{ left: 290, bottom: 22 }} paused={videoPaused} soundOn={soundOn} onTogglePause={handleTogglePause} onToggleSound={handleToggleSound} onRestart={handleRestart} /><Cursor x={(200 + 200 * k) * (1 - j) + 330 * j} y={(170 + 40 * k) * (1 - j) + 270 * j} /></>;
}
function Share({ t }) { let n = ease(t, 19100, 19500) * (1 - ease(t, 25100, 25600)); return <><WhatsAppBotPreview t={t} />{n > 0 && <div className="notification" style={{ opacity: n, transform: `translateX(${(1 - n) * 24}px)` }}><span className="notification-icon wa-notify"><svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M12 3a9 9 0 0 0-7.79 13.5L3 21l4.65-1.18A9 9 0 1 0 12 3Zm4.25 12.63c-.18.51-1.05.98-1.46 1.04-.37.05-.84.08-1.36-.08-.31-.1-.71-.23-1.22-.45-2.14-.92-3.54-3.08-3.65-3.22-.11-.14-.87-1.16-.87-2.21 0-1.05.55-1.56.75-1.78.2-.21.43-.27.57-.27h.41c.13 0 .31-.05.48.37.18.43.61 1.49.66 1.6.05.11.09.24.02.38-.07.14-.11.23-.21.35-.11.13-.22.28-.31.38-.11.1-.22.21-.09.43.13.21.56.92 1.2 1.49.82.73 1.52.96 1.73 1.07.21.1.34.09.47-.05.13-.14.54-.63.68-.85.14-.21.29-.18.48-.11.2.07 1.25.59 1.46.7.21.1.36.16.41.25.05.09.05.52-.13 1.03Z" /></svg></span><div><b>Booked · Token #P014 <small>now</small></b><p>Reminders (24h/2h/30m) &amp; Turn Alert</p></div></div>}</> }
const features = [['Multi-branch WhatsApp routing.', 'Routes incoming messages by phone_number_id to each clinic and branch automatically.'], ['Leave, break & buffer aware.', 'Respects doctor leaves, breaks, slot buffers, and daily quotas in real time.'], ['Double-booking guard.', 'Prevents race conditions and offers alternative slots immediately if a slot is taken.'], ['Family-safe patient matching.', 'Matches patients by both phone number and full name so family records stay separate.'], ['24h, 2h & 30m reminders.', 'Automated WhatsApp appointment reminders plus next-day follow-up reminders.'], ['Turn, delay & reschedule alerts.', 'Notifies waiting patients on delays, reschedules, cancellations, and next-in-queue turns.']];
export default function App() {
    const [revision, setRevision] = useState(0); const [state, setState] = useState({ scene: 0, t: 0 }); const [soundOn, setSoundOn] = useState(false); const [userMuted, setUserMuted] = useState(false); const [videoPaused, setVideoPaused] = useState(false); const [inView, setInView] = useState(true); const stateRef = useRef(state), durationsRef = useRef(durations), box = useRef(null), visible = useRef(true), pausedRef = useRef(false); const [scale, setScale] = useState(1); stateRef.current = state; durationsRef.current = durations;
    useEffect(() => { let r = new ResizeObserver(([e]) => setScale(e.contentRect.width / 1040)); r.observe(box.current); let o = new IntersectionObserver(([e]) => { visible.current = e.isIntersecting; setInView(e.isIntersecting); }, { rootMargin: '-15% 0px -15% 0px' }); o.observe(box.current); let id, last = performance.now(); function tick(now) { let delta = Math.min(48, now - last); last = now; if (visible.current && !document.hidden && !pausedRef.current) { let { scene, t } = stateRef.current; const dur = durationsRef.current; t += delta; if (t >= dur[scene]) { scene = (scene + 1) % 3; t = 0 } setState({ scene, t }); } id = requestAnimationFrame(tick) } id = requestAnimationFrame(tick); return () => { cancelAnimationFrame(id); r.disconnect(); o.disconnect() } }, []);
    const { scene, t } = state; return <main><section id="instant"><div className="section-inner"><header><div className="badge"><span><svg viewBox="0 0 16 24" width="12" height="14" fill="currentColor"><path d="M11 0 0 13l6 2-2 9L16 11l-6-3z" /></svg></span>WhatsApp Booking</div><h1>Book on WhatsApp.<br />Token is ready instantly.</h1><p><strong>HealthSync</strong> books doctor slots, assigns a live queue token, and shares tracking links in seconds — so patients <strong>check queue status in the browser</strong>, no app needed.</p></header><div className="demo" ref={box}><div className="canvas" style={{ transform: `scale(${scale})` }}><div className="desktop" key={`${scene}-${revision}`}>{scene === 0 ? <Record t={t} inView={inView} soundOn={soundOn} userMuted={userMuted} videoPaused={videoPaused} onToggleSound={(next) => { setSoundOn(next); setUserMuted(!next); pausedRef.current = next || videoPaused; }} onTogglePause={(nextPaused) => { setVideoPaused(nextPaused); pausedRef.current = nextPaused || soundOn; }} onRestart={() => { setVideoPaused(false); pausedRef.current = soundOn; setState({ scene: 0, t: 0 }); }} onAutoUnmuted={() => setSoundOn(true)} onSoundBlocked={() => setSoundOn(false)} /> : scene === 1 ? <Share t={t} /> : <ClmsConsultPreview t={t} onInteract={() => { pausedRef.current = true }} onReplay={() => { pausedRef.current = false; setState({ scene: 2, t: 0 }) }} />}</div></div><div className="tabs"><span className="tab-highlight" style={{ width: [98, 147, 108][scene], transform: `translateX(${[0, 100, 249][scene]}px)` }}><i style={{ width: `${t / durations[scene] * 100}%` }} /></span>{titles.map((title, i) => <button key={title} aria-pressed={scene === i} onClick={() => { pausedRef.current = false; setVideoPaused(false); if (i === 0) setUserMuted(false); setRevision(n => n + 1); setState({ scene: i, t: 0 }) }}><TabIcon i={i} />{title}</button>)}</div></div><p className="caption" key={scene}><b>{leads[scene]}</b> {descriptions[scene]}</p><ul className="features">{features.map(([title, body], i) => <li key={title}><span className="feature-icon"><Icon kind={i} /></span><b>{title}</b> {body}</li>)}</ul></div></section></main>
}
