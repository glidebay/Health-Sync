"use client";
import React, { useEffect, useRef } from "react";

const WELCOME_BANNER =
  "https://res.cloudinary.com/r5yf9v8s/image/upload/v1796622398/whatsapp_welcome_banner_1796622041798.jpg";
const CONFIRMED_BANNER =
  "https://res.cloudinary.com/r5yf9v8s/image/upload/v1796623554/healthsync_whatsapp_confirmation_banner_1796623412604.jpg";
const TURN_ALERT_BANNER =
  "https://res.cloudinary.com/r5yf9v8s/image/upload/v1796625246/healthsync_whatsapp_alert_banner_1796625140091.jpg";

export default function WhatsAppBotPreview({ t = 0 }) {
  const scrollRef = useRef(null);

  const stage =
    t >= 22200 ? 18 :
    t >= 19000 ? 17 :
    t >= 18300 ? 16 :
    t >= 16200 ? 15 :
    t >= 15600 ? 14 :
    t >= 14100 ? 13 :
    t >= 13500 ? 12 :
    t >= 12000 ? 11 :
    t >= 11400 ? 10 :
    t >= 9900 ? 9 :
    t >= 9300 ? 8 :
    t >= 7700 ? 7 :
    t >= 7100 ? 6 :
    t >= 5700 ? 5 :
    t >= 5100 ? 4 :
    t >= 3300 ? 3 :
    t >= 2700 ? 2 :
    t >= 500 ? 1 : 0;

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: stage <= 1 ? "auto" : "smooth" });
  }, [stage]);

  const typingText =
    t >= 2100 && t < 2700 ? "Ananya Menon" :
    t >= 4600 && t < 5100 ? "28" :
    t >= 6600 && t < 7100 ? "Female" :
    t >= 8800 && t < 9300 ? "Dr. Harish Kumar" :
    t >= 10900 && t < 11400 ? "Today" :
    t >= 13000 && t < 13500 ? "Morning" :
    t >= 15100 && t < 15600 ? "10:30 AM" :
    t >= 17800 && t < 18300 ? "Confirm Booking" :
    "";

  const stepLabel =
    stage >= 18 ? "Turn Alert" :
    stage >= 17 ? "Step 9/9 · Booked" :
    stage >= 15 ? "Step 8/9 · Review" :
    stage >= 13 ? "Step 7/9 · Slot" :
    stage >= 11 ? "Step 6/9 · Period" :
    stage >= 9 ? "Step 5/9 · Date" :
    stage >= 7 ? "Step 4/9 · Doctor" :
    stage >= 5 ? "Step 3/9 · Gender" :
    stage >= 3 ? "Step 2/9 · Age" :
    "Step 1/9 · Greeting";

  return (
    <div className="chat">
      <div className="chat-title">
        <span className="dots"><i /><i /><i /></span>
        <span className="wa-badge">WA</span>
        <b>Bharath Medguru · Main Branch</b>
        <span>{stepLabel}</span>
      </div>

      <div className="messages wa-scroll" ref={scrollRef}>
        <div className="message wa-out">
          <div>
            <p>Hi</p>
            <small>10:40 ✓✓</small>
          </div>
        </div>

        {stage >= 1 && (
          <div className="message wa-in fade">
            <div>
              <img className="wa-banner" src={WELCOME_BANNER} alt="HealthSync Welcome" />
              <b>HealthSync Bot <small>10:40</small></b>
              <p>Hello! 👋 Welcome to <b>Bharath Medguru</b> (<i>Main Branch</i>).</p>
              <p className="wa-sub">May I know your full name?</p>
              <div className="wa-cta">🔗 Online Booking · healthsync-amber.vercel.app</div>
            </div>
          </div>
        )}

        {stage >= 2 && (
          <div className="message wa-out fade">
            <div>
              <p>Ananya Menon</p>
              <small>10:40 ✓✓</small>
            </div>
          </div>
        )}

        {stage >= 3 && (
          <div className="message wa-in fade">
            <div>
              <b>HealthSync Bot <small>10:40</small></b>
              <p>Thank you, Ananya! What is your age?</p>
            </div>
          </div>
        )}

        {stage >= 4 && (
          <div className="message wa-out fade">
            <div>
              <p>28</p>
              <small>10:41 ✓✓</small>
            </div>
          </div>
        )}

        {stage >= 5 && (
          <div className="message wa-in fade">
            <div>
              <b>HealthSync Bot <small>10:41</small></b>
              <p>Please select your gender.</p>
              <div className="wa-chips">
                <span>Male</span>
                <span className={stage >= 6 ? "picked" : ""}>Female</span>
                <span>Other</span>
              </div>
            </div>
          </div>
        )}

        {stage >= 6 && (
          <div className="message wa-out fade">
            <div>
              <p>Female</p>
              <small>10:41 ✓✓</small>
            </div>
          </div>
        )}

        {stage >= 7 && (
          <div className="message wa-in fade">
            <div>
              <b>HealthSync Bot <small>10:41</small></b>
              <p>Which doctor would you like to consult?</p>
              <div className="wa-chips">
                <span className={stage >= 8 ? "picked" : ""}>1. Dr. Harish Kumar · General · ₹500</span>
                <span>2. Dr. Meera Nair · Pediatrics · ₹600</span>
              </div>
            </div>
          </div>
        )}

        {stage >= 8 && (
          <div className="message wa-out fade">
            <div>
              <p>Dr. Harish Kumar</p>
              <small>10:41 ✓✓</small>
            </div>
          </div>
        )}

        {stage >= 9 && (
          <div className="message wa-in fade">
            <div>
              <b>HealthSync Bot <small>10:41</small></b>
              <p>Please select your preferred appointment date.</p>
              <div className="wa-chips">
                <span className={stage >= 10 ? "picked" : ""}>1. Today (Dec 17)</span>
                <span>2. Tomorrow (Dec 18)</span>
                <span>3. Sat, Dec 19</span>
              </div>
            </div>
          </div>
        )}

        {stage >= 10 && (
          <div className="message wa-out fade">
            <div>
              <p>Today</p>
              <small>10:41 ✓✓</small>
            </div>
          </div>
        )}

        {stage >= 11 && (
          <div className="message wa-in fade">
            <div>
              <b>HealthSync Bot <small>10:42</small></b>
              <p>What is your preferred consultation time?</p>
              <div className="wa-chips">
                <span className={stage >= 12 ? "picked" : ""}>Morning (6)</span>
                <span>Afternoon (4)</span>
                <span>Evening (5)</span>
              </div>
            </div>
          </div>
        )}

        {stage >= 12 && (
          <div className="message wa-out fade">
            <div>
              <p>Morning</p>
              <small>10:42 ✓✓</small>
            </div>
          </div>
        )}

        {stage >= 13 && (
          <div className="message wa-in fade">
            <div>
              <b>HealthSync Bot <small>10:42</small></b>
              <p>Available Morning slots (15m + buffer checked):</p>
              <div className="wa-chips">
                <span>10:00 AM</span>
                <span>10:15 AM</span>
                <span className={stage >= 14 ? "picked" : ""}>10:30 AM</span>
                <span>10:45 AM</span>
              </div>
            </div>
          </div>
        )}

        {stage >= 14 && (
          <div className="message wa-out fade">
            <div>
              <p>10:30 AM</p>
              <small>10:42 ✓✓</small>
            </div>
          </div>
        )}

        {stage >= 15 && (
          <div className="message wa-in fade">
            <div>
              <b>Review Appointment Details <small>10:42</small></b>
              <p className="wa-meta">
                • <b>Patient:</b> Ananya Menon (28y / Female)<br />
                • <b>Doctor:</b> Dr. Harish Kumar<br />
                • <b>Date &amp; Time:</b> Today · Morning · <b>10:30 AM</b>
              </p>
              <div className="wa-btn-row">
                <span className="wa-btn-confirm">✓ Confirm Booking</span>
                <span className="wa-btn-cancel">Cancel Booking</span>
              </div>
            </div>
          </div>
        )}

        {stage >= 16 && (
          <div className="message wa-out fade">
            <div>
              <p>Confirm Booking</p>
              <small>10:42 ✓✓</small>
            </div>
          </div>
        )}

        {stage >= 17 && (
          <div className="message wa-in fade">
            <div>
              <img className="wa-banner" src={CONFIRMED_BANNER} alt="Booking Confirmed" />
              <b>🎉 Appointment Successfully Booked! <small>10:42</small></b>
              <p className="wa-meta">
                🎫 <b>Queue Token: P014</b> · 👤 Ananya Menon<br />
                🩺 Dr. Harish Kumar · ⏰ Today, 10:30 AM<br />
                🏥 Bharath Medguru (Main Branch)
              </p>
              <div className="wa-cta">🔗 View Booking Pass · healthsync-amber.vercel.app</div>
            </div>
          </div>
        )}

        {stage >= 18 && (
          <div className="message wa-in fade">
            <div>
              <img className="wa-banner" src={TURN_ALERT_BANNER} alt="Turn Alert" />
              <b>🔔 You&apos;re Next for Consultation! <small>now</small></b>
              <p className="wa-meta">
                Please enter <b>Cabin 01</b> for <b>Dr. Harish Kumar</b>.<br />
                🎫 Token: <b>P014</b> · ⏰ Slot: <b>10:30 AM</b>
              </p>
            </div>
          </div>
        )}
      </div>

      <div className="message-input">
        {typingText ? (
          <span className="wa-typing">
            {typingText}
            <span className="caret" />
          </span>
        ) : (
          "Reply Hi or Book anytime on WhatsApp..."
        )}
      </div>
    </div>
  );
}
