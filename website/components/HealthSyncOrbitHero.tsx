"use client";

import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";

const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Newsreader:ital,opsz,wght@0,6..72,400..500;1,6..72,400&display=swap');

:where(.oh *){box-sizing:border-box;margin:0;padding:0}
.oh{position:relative;width:100%;height:calc(970px * var(--oh-s,1));overflow:hidden;background:#fbfaf7;border-bottom:1px solid rgba(20,20,20,0.06)}
.oh .oh-stage{position:absolute;left:0;top:0;width:1440px;height:970px;transform:scale(var(--oh-s,1));transform-origin:0 0;font-family:"Inter",system-ui,sans-serif;color:#111;-webkit-font-smoothing:antialiased;line-height:normal;letter-spacing:normal;text-align:left;font-weight:400}
.oh a,.oh button{color:inherit;text-decoration:none;border:0;background:none;font-family:inherit}
.oh .abs{position:absolute}

/* Subtle architectural grid whisper on the cream canvas */
.oh .oh-grid{position:absolute;inset:0;pointer-events:none;background-image:radial-gradient(circle at 50% 62%,rgba(37,99,235,0.07) 0%,rgba(16,185,129,0.03) 34%,transparent 65%),linear-gradient(to right,rgba(20,20,20,0.022) 1px,transparent 1px),linear-gradient(to bottom,rgba(20,20,20,0.022) 1px,transparent 1px);background-size:100% 100%,96px 96px,96px 96px;mask-image:radial-gradient(ellipse 80% 78% at 50% 52%,#000 35%,transparent 96%)}

/* Nav — exact OrbitHero editorial style */
.oh .logo{left:84px;top:30px;display:inline-flex;align-items:center;gap:9px;font-size:22px;font-weight:600;letter-spacing:-.035em;line-height:28px;color:#111;z-index:10;animation:oh-drop .8s cubic-bezier(.2,.8,.2,1) .08s both}
.oh .logo img{width:26px;height:26px;border-radius:7px;object-fit:contain;display:block}
.oh .logo sup{font-size:10px;font-weight:500;vertical-align:top;position:relative;top:-3px;margin-left:1px;line-height:inherit}
.oh .menu{left:50%;transform:translateX(-50%);top:26px;height:38px;border-radius:19px;background:#fbfaf7;box-shadow:inset 0 0 0 1px #ebe9e4,0 1px 2px rgba(0,0,0,.03);display:flex;align-items:center;gap:2px;padding:0 4px;z-index:10;animation:oh-drop-c .8s cubic-bezier(.2,.8,.2,1) .12s both}
.oh .menu a,.oh .menu button{height:30px;padding:0 16px;border-radius:15px;display:grid;place-items:center;font-size:13.4px;font-weight:500;color:#1b1b1b;letter-spacing:-.01em;transition:background .25s;cursor:pointer;white-space:nowrap}
.oh .menu a:hover,.oh .menu button:hover{background:#f1efea}
.oh .menu a.on,.oh .menu button.on{background:#fff;box-shadow:0 1px 2px rgba(0,0,0,.06),0 4px 10px -4px rgba(0,0,0,.08)}
.oh .app{left:1208px;top:26px;width:148px;height:38px;border-radius:19px;background:#151515;color:#fff;display:flex;align-items:center;justify-content:center;gap:7px;font-size:13.5px;font-weight:500;letter-spacing:-.01em;z-index:10;animation:oh-drop .8s cubic-bezier(.2,.8,.2,1) .16s both;transition:background .2s ease}
.oh .app:hover{background:#222}
.oh .app svg{width:12px;height:12px;transition:transform .3s cubic-bezier(.3,1.4,.5,1)}
.oh .app:hover svg{transform:translate(2px,-2px)}
@keyframes oh-drop{from{opacity:0;transform:translateY(-12px)}to{opacity:1;transform:none}}
@keyframes oh-drop-c{from{opacity:0;transform:translateX(-50%) translateY(-12px)}to{opacity:1;transform:translateX(-50%)}}

/* Headline */
.oh .h1{left:0;right:0;top:128px;margin:0!important;padding:0!important;text-align:center;font-family:"Newsreader",Georgia,serif;color:#121212;z-index:4}
.oh .h1 .l1{display:block;font-weight:500;font-size:88px;line-height:1.0;font-variation-settings:'opsz' 72;letter-spacing:-0.052em;word-spacing:0.05em}
.oh .h1 .l2{display:block;font-style:italic;font-weight:400;font-size:88px;line-height:1.02;font-variation-settings:'opsz' 72;letter-spacing:-0.048em;word-spacing:0.05em}
.oh .sub{left:0;right:0;top:322px;margin:0!important;text-align:center;font-size:16px;line-height:23px;color:#6f6e6a;letter-spacing:-0.01em;z-index:4}
.oh .btn{top:390px;height:48px;border-radius:24px;display:flex;align-items:center;justify-content:center;gap:10px;font-size:15px;font-weight:500;letter-spacing:-0.015em;cursor:pointer;z-index:6;transition:transform .2s ease,box-shadow .25s ease,background .2s ease}
.oh .btn:hover{transform:translateY(-1px)}
.oh .go{left:532px;width:194px;background:#141414;color:#fff;box-shadow:0 12px 26px -12px rgba(0,0,0,.55)}
.oh .go:hover{background:#222}
.oh .go svg,.oh .watch svg{width:12px;height:12px;transition:transform .3s cubic-bezier(.3,1.4,.5,1)}
.oh .go:hover svg{transform:translateX(3px)}
.oh .watch{left:740px;width:172px;background:#fdfcfa;color:#141414;box-shadow:inset 0 0 0 1px #e2e0da,0 8px 20px -12px rgba(0,0,0,.18)}
.oh .watch:hover{background:#fff}
.oh .watch i{width:22px;height:22px;border-radius:50%;background:#141414;display:grid;place-items:center}
.oh .watch i svg{width:8px;height:8px;margin-left:1.5px}

/* Centerpiece: sculpted clinical arch portrait + live ECG telemetry inside 3D orbital ring */
.oh .scene{left:0;top:0;width:1440px;height:970px;perspective:1980px;perspective-origin:907px 760px;pointer-events:none;z-index:2}
.oh .world{position:absolute;inset:0;transform-style:preserve-3d}

.oh .aura{position:absolute;left:470px;top:430px;width:500px;height:500px;border-radius:50%;background:radial-gradient(circle,rgba(37,99,235,0.16) 0%,rgba(16,185,129,0.09) 42%,rgba(251,250,247,0) 72%);filter:blur(34px);transform:translateZ(-40px);animation:oh-breathe 7s ease-in-out infinite}

.oh .core-arch{position:absolute;left:532px;top:446px;width:376px;height:504px;border-radius:210px 210px 30px 30px;background:#eef0ec;box-shadow:inset 0 0 0 1px rgba(255,255,255,0.9),0 36px 80px -36px rgba(15,23,42,0.34),0 0 0 10px rgba(255,255,255,0.52);overflow:hidden;transform:translateZ(0);animation:oh-head 1.35s cubic-bezier(.2,.8,.2,1) .35s both}
.oh .core-arch img.doc{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:50% 18%;filter:contrast(1.04) saturate(0.92)}
.oh .core-arch .doc-vignette{position:absolute;inset:0;background:linear-gradient(180deg,rgba(251,250,247,0.08) 0%,rgba(15,23,42,0) 42%,rgba(15,23,42,0.48) 78%,rgba(15,23,42,0.82) 100%)}

.oh .core-pill{position:absolute;top:24px;left:50%;transform:translateX(-50%);display:inline-flex;align-items:center;gap:8px;padding:7px 14px;border-radius:999px;background:rgba(255,255,255,0.88);backdrop-filter:blur(12px);border:1px solid rgba(255,255,255,0.9);box-shadow:0 8px 20px -10px rgba(15,23,42,0.3);font-size:11px;font-weight:600;letter-spacing:0.06em;text-transform:uppercase;color:#111;white-space:nowrap}
.oh .core-pill i{width:7px;height:7px;border-radius:50%;background:#10b981;box-shadow:0 0 0 3px rgba(16,185,129,0.22);animation:oh-dot 2s ease-in-out infinite}

.oh .core-hud{position:absolute;left:18px;right:18px;bottom:20px;padding:14px 16px;border-radius:20px;background:rgba(15,23,42,0.58);backdrop-filter:blur(16px);border:1px solid rgba(255,255,255,0.18);color:#fff}
.oh .core-hud-top{display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;font-size:11px}
.oh .core-hud-top strong{font-weight:600;font-size:12.5px;letter-spacing:-0.01em}
.oh .core-hud-top span{padding:2px 8px;border-radius:999px;background:rgba(16,185,129,0.2);border:1px solid rgba(52,211,153,0.35);color:#a7f3d0;font-size:10px;font-weight:600;letter-spacing:0.04em}
.oh .core-ecg{width:100%;height:34px;display:block;overflow:visible}
.oh .core-ecg path.track{fill:none;stroke:rgba(255,255,255,0.16);stroke-width:1.4}
.oh .core-ecg path.beat{fill:none;stroke:#6ee7b7;stroke-width:2.1;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:120 340;animation:oh-ecg 3.2s linear infinite;filter:drop-shadow(0 0 6px rgba(110,231,183,0.75))}
.oh .core-hud-stats{margin-top:8px;padding-top:8px;border-top:1px solid rgba(255,255,255,0.12);display:flex;align-items:center;justify-content:space-between;font-size:10.5px;color:rgba(255,255,255,0.78)}
.oh .core-hud-stats b{color:#fff;font-weight:600}

/* 3D orbital cylinder — glides cleanly across the lower shoulders so the doctor's face is always 100% clear */
.oh .ringwrap{position:absolute;left:720px;top:848px;width:0;height:0;transform-style:preserve-3d;animation:oh-ringin 1.6s cubic-bezier(.2,.8,.2,1) .6s both}
.oh .orb{position:absolute;left:0;top:0;transform-style:preserve-3d;transform:rotateX(8deg) rotateZ(-1.6deg)}
.oh .spin,.oh .pnl{position:absolute;left:0;top:0;transform-style:preserve-3d}
.oh .path{position:absolute;border-radius:50%;box-shadow:inset 0 0 0 1px rgba(30,30,30,.14);clip-path:inset(0 0 50% 0);animation:oh-facein 1.1s ease .8s both}
.oh .st{position:absolute;overflow:hidden;transition:opacity .5s;animation:oh-facein 1.1s ease .8s both}
.oh .pn{position:absolute;left:0;top:0;border-radius:14px;overflow:hidden}
.oh .pn.glass{background:linear-gradient(100deg,#efefed,#f8f8f7 42%,#e3e3e1);box-shadow:inset 0 0 0 1px #fff,inset 0 -14px 24px rgba(0,0,0,.04)}
.oh .pn.tile{background:#ccc center/cover no-repeat;box-shadow:inset 0 0 0 2px rgba(255,255,255,.72)}
.oh .pn.drk{background:linear-gradient(90deg,#1e293b,#64748b 62%,#cbd5e1)}
.oh .pn .ct{position:absolute;inset:0;transition:opacity .35s}
.oh .bk .pn .ct{opacity:0}
.oh .bk .pn,.oh .bk .pn.tile,.oh .bk .pn.drk{background:#ecebe8!important;box-shadow:none}
.oh .pn i{position:absolute;left:18px;top:50%;width:29px;height:29px;margin-top:-14.5px;border-radius:9px;display:grid;place-items:center;box-shadow:inset 0 1px 0 rgba(255,255,255,.55)}
.oh .pn i svg{width:14px;height:14px}
.oh .pn b{position:absolute;left:56px;font-size:18px;font-weight:500;letter-spacing:-0.025em;color:#141414;line-height:20px;white-space:nowrap}
.oh .pn small{position:absolute;left:56px;font-size:10.4px;color:#6e6d69;letter-spacing:-0.005em;white-space:nowrap}
.oh .ic-g{background:linear-gradient(150deg,#86efac,#10b981)}
.oh .ic-p{background:linear-gradient(150deg,#c4b5fd,#7c3aed)}
.oh .ic-o{background:linear-gradient(150deg,#fdba74,#f97316)}
.oh .ic-b{background:linear-gradient(150deg,#93c5fd,#2563eb)}
.oh .ic-k{background:linear-gradient(150deg,#fda4af,#e11d48)}
.oh .ic-t{background:linear-gradient(150deg,#99f6e4,#0d9488)}

/* Connecting animated bezier lines */
.oh .lines{left:0;top:0;width:1440px;height:1010px;pointer-events:none;overflow:visible;z-index:1}
.oh .lines path{fill:none;stroke:#d2d0ca;stroke-width:1.2}
.oh .lines .pulse{stroke:#2563eb;stroke-width:1.6;stroke-linecap:round;stroke-dasharray:28 600;animation:oh-pulse 5.2s cubic-bezier(.45,0,.3,1) 2.2s infinite both}
.oh .lines .pulse.r{stroke:#10b981;animation-delay:4.1s}

/* Floating side cards */
.oh .card{position:absolute;border-radius:24px;background:#fdfdfc;box-shadow:0 1px 0 rgba(255,255,255,.9) inset,0 0 0 1px rgba(0,0,0,.04),0 24px 44px -22px rgba(40,35,25,.28);z-index:5}
.oh .cardL{left:102px;top:274px;width:212px;height:202px;transform:rotate(-6deg);animation:oh-popL 1.1s cubic-bezier(.2,1.25,.35,1) .95s both}
.oh .cardR{left:1126px;top:372px;width:202px;height:192px;transform:rotate(7deg);border-radius:22px;animation:oh-popR 1.1s cubic-bezier(.2,1.25,.35,1) 1.1s both}
.oh .cardL .float{position:absolute;inset:0;animation:oh-floatA 6s ease-in-out 2.1s infinite}
.oh .cardR .float{position:absolute;inset:0;animation:oh-floatB 6.8s ease-in-out 2.5s infinite}
.oh .cardL .wave{position:absolute;left:28px;top:28px;width:36px;height:36px;border-radius:50%;background:#eff6ff;border:1px solid #dbeafe;display:flex;align-items:center;justify-content:center;gap:2.5px}
.oh .wave b{width:2.2px;border-radius:2px;background:#2563eb;animation:oh-eq 1.2s ease-in-out infinite}
.oh .wave b:nth-child(1){height:5px;animation-delay:-.2s}.oh .wave b:nth-child(2){height:12px;animation-delay:-.5s}.oh .wave b:nth-child(3){height:17px;animation-delay:-.1s}.oh .wave b:nth-child(4){height:12px;animation-delay:-.7s}.oh .wave b:nth-child(5){height:5px;animation-delay:-.35s}
.oh .card h4{position:absolute;font-size:17px;line-height:21px;font-weight:600;letter-spacing:-0.025em;color:#141414}
.oh .card p{position:absolute;font-size:13px;line-height:17.5px;color:#7d7c78;letter-spacing:-0.01em}
.oh .cardL h4{left:28px;top:82px}.oh .cardL p{left:28px;top:132px}
.oh .cardR h4{left:26px;top:80px}.oh .cardR p{left:26px;top:130px}
.oh .stack{position:absolute;left:26px;top:26px;display:flex}
.oh .stack i{width:31px;height:31px;border-radius:50%;background:#d8dce2 center/cover;box-shadow:0 0 0 2px #fdfdfc;margin-right:-8px}
.oh .stack i.plus{background:#111;display:grid;place-items:center;font-style:normal;font-size:15px;font-weight:500;color:#fff;box-shadow:0 4px 12px -4px rgba(0,0,0,.22),0 0 0 2px #fdfdfc}

/* Rotating circular stamp badge */
.oh .badge{left:1256px;top:164px;width:96px;height:96px;z-index:5;animation:oh-pop .9s cubic-bezier(.2,1.3,.4,1) .95s both}
.oh .badge .orb-spin{width:96px;height:96px;animation:oh-spin 22s linear infinite}
.oh .badge text{font-family:"Inter",sans-serif;font-size:8.4px;font-weight:600;letter-spacing:.19em;fill:#232323}
.oh .badge .star{position:absolute;left:33.5px;top:33.5px;width:29px;height:29px;animation:oh-twinkle 4s ease-in-out 2s infinite}

/* Corners */
.oh .tl-line{left:84px;top:752px;width:30px;height:2px;background:#d9d7d2;border-radius:1px;z-index:4}
.oh .trusted{left:84px;top:768px;font-size:15px;line-height:20px;color:#73726e;letter-spacing:-0.01em;z-index:4}
.oh .avs{left:84px;top:824px;display:flex;z-index:4}
.oh .avs i{width:34px;height:34px;border-radius:50%;background:#c5cbd3 center/cover;box-shadow:0 0 0 2.5px #fbfaf7;margin-right:-9px;animation:oh-pop .6s cubic-bezier(.2,1.4,.4,1) both}
.oh .avs i:nth-child(1){animation-delay:1.3s}.oh .avs i:nth-child(2){animation-delay:1.38s}.oh .avs i:nth-child(3){animation-delay:1.46s}.oh .avs i:nth-child(4){animation-delay:1.54s}.oh .avs i:nth-child(5){animation-delay:1.62s}
.oh .avs i.plus{background:#111;display:grid;place-items:center;font-style:normal;font-size:14px;font-weight:500;color:#fff;box-shadow:0 6px 16px -6px rgba(0,0,0,.25),0 0 0 2.5px #fbfaf7}

.oh .br-star{left:1254px;top:786px;width:22px;height:24px;animation:oh-twinkle 4s ease-in-out 2s infinite;z-index:4}
.oh .br-line{left:1208px;top:830px;width:28px;height:2px;background:#d9d7d2;border-radius:1px;z-index:4}
.oh .calm{left:1254px;top:824px;font-size:15.5px;line-height:20px;color:#73726e;letter-spacing:-0.01em;z-index:4}

/* Animations */
@keyframes oh-rise{from{opacity:0;translate:0 18px;filter:blur(10px)}to{opacity:1;translate:0 0;filter:blur(0)}}
@keyframes oh-head{from{opacity:0;transform:translateY(54px) scale(.96);filter:blur(12px)}to{opacity:1;transform:none;filter:none}}
@keyframes oh-popL{from{opacity:0;transform:rotate(-15deg) translate(-28px,18px) scale(.88);filter:blur(8px)}to{opacity:1;transform:rotate(-6deg);filter:none}}
@keyframes oh-popR{from{opacity:0;transform:rotate(16deg) translate(28px,18px) scale(.88);filter:blur(8px)}to{opacity:1;transform:rotate(7deg);filter:none}}
@keyframes oh-floatA{0%,100%{translate:0 0;rotate:0deg}50%{translate:0 -9px;rotate:-1deg}}
@keyframes oh-floatB{0%,100%{translate:0 0;rotate:0deg}50%{translate:0 -8px;rotate:1.2deg}}
@keyframes oh-draw{from{stroke-dashoffset:var(--len)}to{stroke-dashoffset:0}}
@keyframes oh-pulse{0%{stroke-dashoffset:28;opacity:0}10%{opacity:1}55%{opacity:1}72%,100%{stroke-dashoffset:-340;opacity:0}}
@keyframes oh-spin{to{transform:rotate(360deg)}}
@keyframes oh-twinkle{0%,100%{transform:scale(1) rotate(0)}50%{transform:scale(.8) rotate(45deg)}}
@keyframes oh-eq{0%,100%{transform:scaleY(1)}50%{transform:scaleY(.45)}}
@keyframes oh-pop{from{opacity:0;transform:scale(.6)}to{opacity:1;transform:none}}
@keyframes oh-ringin{from{transform:translateY(48px) scale(.76)}to{transform:none}}
@keyframes oh-facein{from{opacity:0}to{opacity:1}}
@keyframes oh-breathe{0%,100%{transform:translateZ(-40px) scale(1);opacity:0.9}50%{transform:translateZ(-40px) scale(1.06);opacity:0.65}}
@keyframes oh-dot{0%,100%{opacity:1;transform:scale(1)}50%{opacity:0.55;transform:scale(0.82)}}
@keyframes oh-ecg{0%{stroke-dashoffset:340}100%{stroke-dashoffset:-120}}

.oh .h1 .l1{animation:oh-rise .95s cubic-bezier(.2,.8,.2,1) .2s both}
.oh .h1 .l2{animation:oh-rise .95s cubic-bezier(.2,.8,.2,1) .35s both}
.oh .sub{animation:oh-rise .85s cubic-bezier(.2,.8,.2,1) .52s both}
.oh .go{animation:oh-rise .8s cubic-bezier(.2,.8,.2,1) .68s both}
.oh .watch{animation:oh-rise .8s cubic-bezier(.2,.8,.2,1) .76s both}
.oh .lines .base{stroke-dasharray:var(--len);animation:oh-draw 1.2s cubic-bezier(.5,0,.2,1) 1.3s both}
.oh .corner{animation:oh-rise .9s cubic-bezier(.2,.8,.2,1) 1.15s both}

/* Dedicated crisp mobile layout (<= 767px) */
.oh .oh-mobile{display:none}
@media (max-width: 767px){
  .oh{height:auto!important;overflow:hidden}
  .oh .oh-stage{display:none!important}
  .oh .oh-mobile{display:flex;flex-direction:column;align-items:center;padding:18px 20px 36px;background:#fbfaf7;font-family:"Inter",system-ui,sans-serif;color:#111;position:relative;text-align:center}
  .oh .ohm-nav{width:100%;display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:20px}
  .oh .ohm-logo{display:inline-flex;align-items:center;gap:8px;font-size:19px;font-weight:600;letter-spacing:-0.035em;color:#111;text-decoration:none}
  .oh .ohm-logo img{width:26px;height:26px;border-radius:7px;object-fit:contain}
  .oh .ohm-logo sup{font-size:9px;font-weight:500;vertical-align:super;position:relative;top:-2px;margin-left:1px}
  .oh .ohm-cta-sm{display:inline-flex;align-items:center;gap:6px;padding:9px 15px;border-radius:999px;background:#151515;color:#fff;font-size:13px;font-weight:500;text-decoration:none;white-space:nowrap}
  .oh .ohm-cta-sm svg{width:11px;height:11px}
  .oh .ohm-nav-pills{width:100%;display:flex;align-items:center;justify-content:center;gap:4px;padding:4px;border-radius:999px;background:#f4f2ed;border:1px solid #e7e4dd;margin-bottom:26px;overflow-x:auto;-webkit-overflow-scrolling:touch}
  .oh .ohm-nav-pills button{padding:7px 13px;border-radius:999px;font-size:12.5px;font-weight:500;color:#444;white-space:nowrap;border:0;background:transparent;cursor:pointer}
  .oh .ohm-nav-pills button.on{background:#fff;color:#111;box-shadow:0 1px 3px rgba(0,0,0,0.08)}
  .oh .ohm-h1{font-family:"Newsreader",Georgia,serif;font-size:44px;line-height:1.02;letter-spacing:-0.045em;color:#121212;margin:0}
  .oh .ohm-h1 em{display:block;font-style:italic;font-weight:400}
  .oh .ohm-sub{margin:16px auto 0;max-width:340px;font-size:14.5px;line-height:1.55;color:#666561}
  .oh .ohm-actions{margin-top:22px;width:100%;max-width:340px;display:flex;flex-direction:column;gap:10px}
  .oh .ohm-btn-dark{height:48px;border-radius:24px;background:#141414;color:#fff;font-size:15px;font-weight:500;display:flex;align-items:center;justify-content:center;gap:8px;text-decoration:none;box-shadow:0 10px 24px -12px rgba(0,0,0,0.45)}
  .oh .ohm-btn-dark svg{width:12px;height:12px}
  .oh .ohm-btn-light{height:46px;border-radius:24px;background:#fff;color:#141414;font-size:14.5px;font-weight:500;border:1px solid #e2e0da;display:flex;align-items:center;justify-content:center;gap:8px;cursor:pointer}
  .oh .ohm-btn-light i{width:20px;height:20px;border-radius:50%;background:#141414;display:grid;place-items:center}
  .oh .ohm-btn-light i svg{width:7px;height:7px;margin-left:1px}
  .oh .ohm-arch{position:relative;margin-top:28px;width:100%;max-width:310px;height:390px;border-radius:165px 165px 26px 26px;overflow:hidden;background:#eef0ec;box-shadow:0 28px 60px -28px rgba(15,23,42,0.32),0 0 0 8px rgba(255,255,255,0.65)}
  .oh .ohm-arch img{width:100%;height:100%;object-fit:cover;object-position:50% 18%}
  .oh .ohm-arch .doc-vignette{position:absolute;inset:0;background:linear-gradient(180deg,rgba(251,250,247,0.06) 0%,rgba(15,23,42,0) 45%,rgba(15,23,42,0.5) 80%,rgba(15,23,42,0.86) 100%)}
  .oh .ohm-arch .core-pill{top:18px;font-size:10px;padding:6px 12px}
  .oh .ohm-arch .core-hud{left:12px;right:12px;bottom:14px;padding:12px 14px;border-radius:18px}
  .oh .ohm-chips{margin-top:22px;width:100%;display:grid;grid-template-columns:1fr 1fr;gap:8px;max-width:360px}
  .oh .ohm-chip{padding:10px 12px;border-radius:14px;background:#fff;border:1px solid #eae8e2;display:flex;align-items:center;gap:9px;text-align:left;box-shadow:0 4px 12px -8px rgba(0,0,0,0.1)}
  .oh .ohm-chip b{display:block;font-size:12.5px;font-weight:600;color:#141414}
  .oh .ohm-chip small{display:block;font-size:10.5px;color:#73726e;line-height:1.25}
  .oh .ohm-chip .dot{width:8px;height:8px;border-radius:50%;flex-shrink:0}
  .oh .ohm-trust{margin-top:22px;font-size:12.5px;color:#73726e;display:flex;flex-direction:column;align-items:center;gap:8px}
  .oh .ohm-avs{display:flex;align-items:center}
  .oh .ohm-avs i{width:28px;height:28px;border-radius:50%;background:#d8dce2 center/cover;border:2px solid #fbfaf7;margin-right:-7px}
}
`;

const ICONS: Record<string, string> = {
  wa: '<svg viewBox="0 0 16 16" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2a5.5 5.5 0 0 0-4.7 8.4L2.5 13.5l3.2-.8A5.5 5.5 0 1 0 8 2z"/></svg>',
  queue: '<svg viewBox="0 0 16 16" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round"><path d="M3 4.5h10M3 8h7M3 11.5h5"/><circle cx="12.5" cy="11" r="1.5" fill="#fff" stroke="none"/></svg>',
  consult: '<svg viewBox="0 0 16 16" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 2.5v3a3 3 0 0 0 6 0v-3"/><path d="M7.5 8.5v2a2.5 2.5 0 0 0 5 0v-1.2"/><circle cx="12.5" cy="8.2" r="1"/></svg>',
  rx: '<svg viewBox="0 0 16 16" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 2.5h8v11H4z"/><path d="M6 6h4M6 9h4M6 11.5h2"/></svg>',
  po: '<svg viewBox="0 0 16 16" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 5h10v8.5H3z"/><path d="M5.5 5V3.5a2.5 2.5 0 0 1 5 0V5"/></svg>',
  fefo: '<svg viewBox="0 0 16 16" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5.5 10.5l5-5a2.8 2.8 0 0 1 4 4l-5 5a2.8 2.8 0 0 1-4-4z"/><path d="M6 6l4 4"/></svg>',
};

const TILES: Record<string, string> = {
  ext: "/images/ride/scene-0.jpg",
  desk: "/images/ride/scene-1.jpg",
  lounge: "/images/ride/scene-2.jpg",
  cabin: "/images/ride/scene-3.jpg",
  pharma: "/images/ride/scene-4.jpg",
};

type Panel = [number, number, number, number, string, any?];
// Evenly spaced 9 panels at 40° intervals around the 360° cylinder — zero overlap guaranteed.
const PANELS: Panel[] = [
  [0.0, 31.0, -4, 76, "card", ["ic-g", "wa", "WhatsApp", "Instant slots & passes."]],
  [40.0, 20.0, -28, 72, "tile", "desk"],
  [80.0, 31.0, 6, 76, "card", ["ic-o", "consult", "Consult", "PIN cabin consult."]],
  [120.0, 20.0, -22, 72, "tile", "pharma"],
  [160.0, 31.0, -6, 76, "card", ["ic-b", "rx", "Rx Print", "Calibrated A4 pads."]],
  [200.0, 31.0, 12, 76, "card", ["ic-k", "po", "PO & GRN", "Shortbook to billing."]],
  [240.0, 20.0, -20, 72, "tile", "cabin"],
  [280.0, 31.0, -4, 76, "card", ["ic-t", "fefo", "FEFO", "Earliest batch first."]],
  [320.0, 31.0, 10, 76, "card", ["ic-p", "queue", "Queue", "Live token sync."]],
];

function renderInner(kind: string, extra: any, W: string, H: number) {
  if (kind === "card") {
    const [icClass, iconKey, title, desc] = extra;
    return `<div class="pn glass" style="width:${W}px;height:${H}px"><div class="ct"><i class="${icClass}">${ICONS[iconKey]}</i><b style="top:${H / 2 - 21}px">${title}</b><small style="top:${H / 2 + 4}px">${desc}</small></div></div>`;
  }
  if (kind === "tile") {
    const src = TILES[extra] || TILES.ext;
    return `<div class="pn tile" style="width:${W}px;height:${H}px;background-image:url(${src});background-position:50% 45%"></div>`;
  }
  return `<div class="pn ${kind}" style="width:${W}px;height:${H}px"></div>`;
}

const AVATARS_RIGHT = [
  "/images/doctor-presenter.jpg",
  "/images/ride/scene-3.jpg",
  "/images/ride/scene-1.jpg",
];

const AVATARS_TRUST = [
  "/images/doctor-presenter.jpg",
  "/images/ride/scene-0.jpg",
  "/images/ride/scene-2.jpg",
  "/images/ride/scene-4.jpg",
];

const Arrow = ({ d }: { d: string }) => (
  <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <path d={d} />
  </svg>
);

export function HealthSyncOrbitHero({ ringSeconds = 46 }: { ringSeconds?: number }) {
  const rootRef = useRef<HTMLElement>(null);
  const spinRef = useRef<HTMLDivElement>(null);
  const [activeNav, setActiveNav] = useState<"features" | "how" | "pharmacy" | "pricing">("features");

  const smoothScrollTo = (selector: string) => {
    const el = document.querySelector(selector) as HTMLElement | null;
    if (!el) return;
    const lenis = (window as unknown as { __lenis?: { scrollTo: (t: HTMLElement, o?: { offset?: number; duration?: number }) => void } }).__lenis;
    if (lenis) {
      lenis.scrollTo(el, { offset: -30, duration: 1.2 });
    } else {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const handleNavClick = (
    key: "features" | "how" | "pharmacy" | "pricing",
    selector: string
  ) => {
    setActiveNav(key);
    smoothScrollTo(selector);
  };

  useLayoutEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => {
      el.style.setProperty("--oh-s", String(e.contentRect.width / 1440));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useLayoutEffect(() => {
    const spin = spinRef.current;
    if (!spin) return;
    const R = 398;
    const MAXSTEP = 3.4;
    const SPEED = 360 / ringSeconds;

    spin.innerHTML = "";
    spin.parentNode?.querySelector(".path")?.remove();

    const path = document.createElement("div");
    path.className = "path";
    path.style.cssText = `width:${2 * (R + 3)}px;height:${2 * (R + 3)}px;left:${-(R + 3)}px;top:${-(R + 3)}px;transform:translateY(-52px) rotateX(90deg)`;
    spin.parentNode?.insertBefore(path, spin);

    const panels = PANELS.map((p) => {
      const [phi, arc, y, H, kind, extra] = p;
      const n = Math.ceil(arc / MAXSTEP);
      const d = arc / n;
      const rad = Math.PI / 180;
      const W = R * arc * rad;
      const slice = W / n;
      const chord = 2 * R * Math.sin((d * rad) / 2) + 1.2;
      const el = document.createElement("div");
      el.className = "pnl";
      el.setAttribute("aria-hidden", "true");

      let html = "";
      for (let i = 0; i < n; i++) {
        const a = phi - arc / 2 + d * (i + 0.5);
        html += `<div class="st" style="width:${chord.toFixed(2)}px;height:${H}px;left:${(-chord / 2).toFixed(2)}px;top:${y - H / 2}px;transform:rotateY(${a.toFixed(3)}deg) translateZ(${(R * Math.cos((d * rad) / 2)).toFixed(2)}px)"><div style="position:absolute;top:0;left:${(-(i * slice) - (chord - slice) / 2).toFixed(2)}px">${renderInner(kind, extra, W.toFixed(1), H)}</div></div>`;
      }
      el.innerHTML = html;
      spin.appendChild(el);
      return { el, phi, back: null as boolean | null };
    });

    const place = (a: number) => {
      spin.style.transform = `rotateY(${a.toFixed(2)}deg)`;
      panels.forEach((p) => {
        const b = Math.cos(((p.phi + a) * Math.PI) / 180) < 0.02;
        if (b !== p.back) {
          p.back = b;
          p.el.classList.toggle("bk", b);
        }
      });
    };

    place(0);
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      place(((now - t0) / 1000) * SPEED);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      path.remove();
    };
  }, [ringSeconds]);

  const scrollToDemo = () => smoothScrollTo(".demo");

  return (
    <section ref={rootRef} className="oh" id="top" aria-label="HealthSync Clinic Operating System Hero">
      <style>{CSS}</style>
      <div className="oh-stage">
        <div className="oh-grid" aria-hidden="true" />

        <a className="abs logo" href="#top">
          <img src="/images/healthsync-logo.png" alt="HealthSync logo" />
          <span>HealthSync<sup>®</sup></span>
        </a>
        <nav className="abs menu" aria-label="Primary">
          <button type="button" className={activeNav === "features" ? "on" : undefined} onClick={() => handleNavClick("features", "#instant")}>Features</button>
          <button type="button" className={activeNav === "how" ? "on" : undefined} onClick={() => handleNavClick("how", ".demo")}>How it works</button>
          <button type="button" className={activeNav === "pharmacy" ? "on" : undefined} onClick={() => handleNavClick("pharmacy", "#agents")}>Pharmacy</button>
          <button type="button" className={activeNav === "pricing" ? "on" : undefined} onClick={() => handleNavClick("pricing", "#pricing")}>Pricing</button>
        </nav>
        <a
          className="abs app"
          href="https://healthsync-amber.vercel.app/?clinic=healthsync-clinic"
          target="_blank"
          rel="noopener noreferrer"
        >
          Open Portal <Arrow d="M3 9L9 3M4 3h5v5" />
        </a>

        <h1 className="abs h1">
          <span className="l1">The complete clinic OS</span>
          <span className="l2">for modern clinics.</span>
        </h1>
        <p className="abs sub">
          WhatsApp slot booking, live token queues, Doctor PIN consults,
          <br />
          calibrated A4 Rx printing, and FEFO pharmacy — in one space.
        </p>

        <a
          className="abs btn go"
          href="https://healthsync-amber.vercel.app/?clinic=healthsync-clinic"
          target="_blank"
          rel="noopener noreferrer"
        >
          Open Web Portal <Arrow d="M1.5 6h9M7 2.5L10.5 6 7 9.5" />
        </a>
        <button type="button" className="abs btn watch" onClick={scrollToDemo}>
          <i>
            <svg viewBox="0 0 8 8">
              <path d="M1 .6v6.8L7 4z" fill="#fff" />
            </svg>
          </i>
          See how it works
        </button>

        {/* Animated connecting bezier curves */}
        <svg className="abs lines" viewBox="0 0 1440 1010" aria-hidden="true">
          <path className="base" style={{ "--len": "240" } as CSSProperties} d="M214 468C214 542 268 616 436 632" />
          <path className="base" style={{ "--len": "230" } as CSSProperties} d="M1222 558C1218 616 1172 658 1004 676" />
          <path className="pulse" d="M214 468C214 542 268 616 436 632" />
          <path className="pulse r" d="M1222 558C1218 616 1172 658 1004 676" />
        </svg>

        {/* 3D Orbital Ring + Sculpted Clinical Arch Portrait Centerpiece */}
        <div className="abs scene">
          <div className="world">
            <div className="aura" aria-hidden="true" />
            <div className="core-arch">
              <img className="doc" src="/images/doctor-presenter.jpg" alt="HealthSync clinical consultation" />
              <div className="doc-vignette" aria-hidden="true" />
              <div className="core-pill">
                <i />
                <span>TOKEN P014 · IN CABIN</span>
              </div>
              <div className="core-hud">
                <div className="core-hud-top">
                  <strong>HealthSync Live Telemetry</strong>
                  <span>SYNCED</span>
                </div>
                <svg className="core-ecg" viewBox="0 0 340 36" aria-hidden="true">
                  <path
                    className="track"
                    d="M0 20 L65 20 L78 20 L86 11 L95 29 L106 3 L116 32 L124 20 L155 20 L215 20 L226 20 L234 11 L243 29 L254 3 L264 32 L272 20 L340 20"
                  />
                  <path
                    className="beat"
                    d="M0 20 L65 20 L78 20 L86 11 L95 29 L106 3 L116 32 L124 20 L155 20 L215 20 L226 20 L234 11 L243 29 L254 3 L264 32 L272 20 L340 20"
                  />
                </svg>
                <div className="core-hud-stats">
                  <span>Queue: <b>Live</b></span>
                  <span>Rx Print: <b>0.4s</b></span>
                  <span>Pharmacy: <b>FEFO</b></span>
                </div>
              </div>
            </div>

            <div className="ringwrap">
              <div className="orb">
                <div className="spin" ref={spinRef} />
              </div>
            </div>
          </div>
        </div>

        {/* Left Floating Card */}
        <div className="card cardL">
          <div className="float">
            <span className="wave" aria-hidden="true">
              <b /><b /><b /><b /><b />
            </span>
            <h4>
              Zero-chaos queues.
              <br />
              Real-time sync.
            </h4>
            <p>
              WhatsApp tokens &amp;
              <br />
              walk-ins unified.
            </p>
          </div>
        </div>

        {/* Right Floating Card */}
        <div className="card cardR">
          <div className="float">
            <span className="stack" aria-hidden="true">
              {AVATARS_RIGHT.map((src) => (
                <i key={src} style={{ backgroundImage: `url(${src})` }} />
              ))}
              <i className="plus">+</i>
            </span>
            <h4>
              Built for doctors,
              <br />
              ready anywhere.
            </h4>
            <p>
              Multi-branch cloud
              <br />
              &amp; PIN security.
            </p>
          </div>
        </div>

        {/* Top-Right Rotating Circular Badge */}
        <div className="abs badge" aria-hidden="true">
          <svg className="orb-spin" viewBox="0 0 96 96">
            <defs>
              <path id="hs-oh-circ" d="M48 48m-38 0a38 38 0 1 1 76 0a38 38 0 1 1 -76 0" />
            </defs>
            <text>
              <textPath href="#hs-oh-circ" startOffset="0" textLength="234">
                HEALTHSYNC CLMS • MODERN CLINICS —
              </textPath>
            </text>
          </svg>
          <svg className="star" viewBox="-15 -15 30 30">
            <path d="M0-15C1-4 3-1.6 13 0C3 1.6 1 4 0 15C-1 4-3 1.6-13 0C-3-1.6-1-4 0-15Z" fill="#141414" />
          </svg>
        </div>

        {/* Bottom-Left Corner */}
        <span className="abs tl-line corner" />
        <p className="abs trusted corner">
          Trusted by modern clinics
          <br />
          &amp; pharmacies nationwide.
        </p>
        <div className="abs avs" aria-hidden="true">
          {AVATARS_TRUST.map((src) => (
            <i key={src} style={{ backgroundImage: `url(${src})` }} />
          ))}
          <i className="plus">+</i>
        </div>

        {/* Bottom-Right Corner */}
        <svg className="abs br-star" viewBox="-11 -12 22 24" aria-hidden="true">
          <path d="M0-12C.8-3.2 2.4-1.2 10 0C2.4 1.2.8 3.2 0 12C-.8 3.2-2.4 1.2-10 0C-2.4-1.2-.8-3.2 0-12Z" fill="#141414" />
        </svg>
        <span className="abs br-line corner" />
        <p className="abs calm corner">
          Less paperwork.
          <br />
          More patient care.
        </p>
      </div>

      {/* Dedicated crisp mobile layout (<= 767px) */}
      <div className="oh-mobile">
        <div className="ohm-nav">
          <a className="ohm-logo" href="#top">
            <img src="/images/healthsync-logo.png" alt="HealthSync logo" />
            <span>HealthSync<sup>®</sup></span>
          </a>
          <a
            className="ohm-cta-sm"
            href="https://healthsync-amber.vercel.app/?clinic=healthsync-clinic"
            target="_blank"
            rel="noopener noreferrer"
          >
            Open Portal <Arrow d="M3 9L9 3M4 3h5v5" />
          </a>
        </div>

        <div className="ohm-nav-pills" role="navigation" aria-label="Mobile sections">
          <button type="button" className={activeNav === "features" ? "on" : undefined} onClick={() => handleNavClick("features", "#instant")}>Features</button>
          <button type="button" className={activeNav === "how" ? "on" : undefined} onClick={() => handleNavClick("how", ".demo")}>Demo</button>
          <button type="button" className={activeNav === "pharmacy" ? "on" : undefined} onClick={() => handleNavClick("pharmacy", "#agents")}>Pharmacy</button>
          <button type="button" className={activeNav === "pricing" ? "on" : undefined} onClick={() => handleNavClick("pricing", "#pricing")}>Pricing</button>
        </div>

        <h1 className="ohm-h1">
          The complete clinic OS
          <em>for modern clinics.</em>
        </h1>
        <p className="ohm-sub">
          WhatsApp slot booking, live token queues, Doctor PIN consults, calibrated A4 Rx printing, and FEFO pharmacy — in one space.
        </p>

        <div className="ohm-actions">
          <a
            className="ohm-btn-dark"
            href="https://healthsync-amber.vercel.app/?clinic=healthsync-clinic"
            target="_blank"
            rel="noopener noreferrer"
          >
            Open Web Portal <Arrow d="M1.5 6h9M7 2.5L10.5 6 7 9.5" />
          </a>
          <button type="button" className="ohm-btn-light" onClick={scrollToDemo}>
            <i>
              <svg viewBox="0 0 8 8">
                <path d="M1 .6v6.8L7 4z" fill="#fff" />
              </svg>
            </i>
            See how it works
          </button>
        </div>

        <div className="ohm-arch">
          <img src="/images/doctor-presenter.jpg" alt="HealthSync clinical consultation" />
          <div className="doc-vignette" aria-hidden="true" />
          <div className="core-pill">
            <i />
            <span>TOKEN P014 · IN CABIN</span>
          </div>
          <div className="core-hud">
            <div className="core-hud-top">
              <strong>Live Telemetry</strong>
              <span>SYNCED</span>
            </div>
            <svg className="core-ecg" viewBox="0 0 340 36" aria-hidden="true">
              <path className="track" d="M0 20 L65 20 L78 20 L86 11 L95 29 L106 3 L116 32 L124 20 L155 20 L215 20 L226 20 L234 11 L243 29 L254 3 L264 32 L272 20 L340 20" />
              <path className="beat" d="M0 20 L65 20 L78 20 L86 11 L95 29 L106 3 L116 32 L124 20 L155 20 L215 20 L226 20 L234 11 L243 29 L254 3 L264 32 L272 20 L340 20" />
            </svg>
            <div className="core-hud-stats">
              <span>Queue: <b>Live</b></span>
              <span>Rx: <b>0.4s</b></span>
              <span>Stock: <b>FEFO</b></span>
            </div>
          </div>
        </div>

        <div className="ohm-chips">
          {[
            { color: "#10b981", title: "WhatsApp", desc: "Instant slots & passes" },
            { color: "#7c3aed", title: "Live Queue", desc: "Tokens & urgent shifts" },
            { color: "#2563eb", title: "Rx Print", desc: "Calibrated A4 pads" },
            { color: "#e11d48", title: "PO & GRN", desc: "Shortbook to billing" },
          ].map((item) => (
            <div className="ohm-chip" key={item.title}>
              <span className="dot" style={{ background: item.color }} />
              <div>
                <b>{item.title}</b>
                <small>{item.desc}</small>
              </div>
            </div>
          ))}
        </div>

        <div className="ohm-trust">
          <div className="ohm-avs" aria-hidden="true">
            {AVATARS_TRUST.map((src) => (
              <i key={src} style={{ backgroundImage: `url(${src})` }} />
            ))}
          </div>
          <span>Trusted by modern clinics &amp; pharmacies nationwide.</span>
        </div>
      </div>
    </section>
  );
}

export default HealthSyncOrbitHero;
