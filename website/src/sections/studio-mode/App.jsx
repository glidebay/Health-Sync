"use client";
import React, { useEffect, useRef, useState } from 'react';

const sceneData = [
  [
    'All 9 Tabs',
    9400,
    'All 9 SettingsView tabs.',
    'Configure Identity & Branding, Custom Rx, Branches, Doctor & Quotas, Shifts & Holidays, Queue Logistics, WhatsApp & Comms, Pharmacy Safeguards & Security.',
    'Welcome to HealthSync Settings. Admins configure nine modules across horizontal tabs: Identity and Branding, Custom Prescription, Branches and Locations, Doctor and Quotas, Weekly Shifts Holidays and Quota Overrides, Queue Logistics, WhatsApp and Comms with Phase 2 Interactive Chatbot, Pharmacy Safeguards with currency symbol, and Security and Access.',
  ],
  [
    'Custom Rx & Branches',
    9600,
    'Letterhead calibrator & Multi-Branch URLs.',
    'Calibrate 10 Rx fields with background print toggle, add branches with Gateway PINs, and copy per-branch Online Booking links.',
    'Under Custom Prescription on Pro, upload your clinic letterhead, toggle pre-printed background printing, and position ten Rx coordinates via drag or arrow keys. Under Branches and Locations, set Gateway PINs, quotas, and copy per-branch Online Booking URLs for one branch on Basic, two on Advanced, or unlimited on Pro.',
  ],
  [
    'Role Gate',
    9200,
    'Strict Role-Based Visibility.',
    'Assistant (1004) sees no Settings; Doctor (1401/3222) accesses Edit Profile (+ PIN), Quotas, Shifts & Custom Rx; Admin (1000/3000/3111) sees full settings.',
    'Role-based visibility protects every workstation. Assistants such as PIN 1004 have Settings hidden for reception and triage focus. Non-Admin Doctors like 1401 or 3222 access Edit Profile including personal PIN changes, Doctor and Quotas, Shifts and Holidays, and Custom Prescription when not on Basic. Clinic Admins see every permitted tab.',
  ],
  [
    'Basic / Adv / Pro',
    9400,
    'Basic, Advanced & Pro plan gating.',
    'Basic: 2 doctors, 1 branch, 1 device/PIN; Advanced: adds Pharmacy FEFO & Currency, 2 branches, 5 doctors, 3 devices; Pro: Custom Rx & Active PIN Devices.',
    'Plan tiers scale from one codebase. Basic supports one branch, two doctors, and a single active device per PIN. Advanced adds Pharmacy Safeguards for FEFO auto-deduction, out-of-stock protection, low-stock thresholds, currency selection, two branches, five doctors, and three devices per PIN. Pro unlocks unlimited scale, Custom Prescription, WhatsApp alerts, and Active PIN Devices.',
  ],
  [
    'Security & Devices',
    9400,
    'Audit Log, RLS Mode, PWA & Active Devices.',
    'Manage Session Timeouts, PWA Offline Caching, Audit Logging Granularity, Row-Level Security Mode, and Pro list_active_pin_sessions Force Logout.',
    'In Security and Access, manage idle Session Timeout Duration, PWA Offline Asset Caching, Audit Logging Granularity from Minimal to Detailed, and Strict or Permissive Row-Level Security mode. On the Pro Plan, Admins view live logged-in terminals via Active PIN Devices and run Refresh Devices or Force Logout anytime.',
  ],
];

const layoutNames = ['Settings + Dr.', 'Split Preview', 'Presenter Only', 'Full Settings'];
const layouts = [
  [[40, 40, 664, 385, 14], [548, 269, 164, 164, 82]],
  [[28, 92, 432, 281, 14], [476, 92, 240, 281, 14]],
  [[28, 92, 432, 281, 14], [0, 0, 744, 465, 0]],
  [[40, 40, 664, 385, 14], [624, 345, 80, 80, 40]],
];

const HORIZONTAL_TABS = [
  { id: 'identity', label: 'Identity & Branding', tier: 'basic', docVisible: false },
  { id: 'custom_rx', label: 'Custom Prescription', tier: 'pro', docVisible: true },
  { id: 'branches', label: 'Branches & Locations', tier: 'advanced', docVisible: false },
  { id: 'quotas', label: 'Doctor & Quotas', tier: 'basic', docVisible: true },
  { id: 'shifts', label: 'Shifts & Holidays', tier: 'basic', docVisible: true },
  { id: 'queue', label: 'Queue Logistics', tier: 'basic', docVisible: false },
  { id: 'whatsapp', label: 'WhatsApp & Comms', tier: 'pro', docVisible: false },
  { id: 'pharmacy', label: 'Pharmacy Safeguards', tier: 'advanced', docVisible: false },
  { id: 'security', label: 'Security & Access', tier: 'basic', docVisible: false },
];

const clamp = (x) => Math.max(0, Math.min(1, x));
const smooth = (x) => {
  const c = clamp(x);
  return c * c * c * (10 - 15 * c + 6 * c * c);
};
const mix = (a, b, t) => a + (b - a) * t;
const ease = (t, a, b) => smooth((t - a) / (b - a));

function Icon({ name }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {name === 'All 9 Tabs' ? (
        <>
          <rect x="3" y="4" width="18" height="4" rx="1.5" />
          <rect x="3" y="11" width="8.5" height="9" rx="1.5" />
          <rect x="13.5" y="11" width="7.5" height="9" rx="1.5" />
        </>
      ) : name === 'Custom Rx & Branches' ? (
        <>
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <path d="M14 2v6h6M8 13h8M8 17h5" />
        </>
      ) : name === 'Role Gate' ? (
        <>
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
        </>
      ) : name === 'Basic / Adv / Pro' ? (
        <>
          <path d="m12 2 9 4.5-9 4.5-9-4.5L12 2Z" />
          <path d="m3 12 9 4.5 9-4.5" />
          <path d="m3 17.5 9 4.5 9-4.5" />
        </>
      ) : name === 'Security & Devices' ? (
        <>
          <rect x="3" y="11" width="18" height="11" rx="2" />
          <path d="M7 11V7a5 5 0 0 1 10 0v4" />
        </>
      ) : (
        <>
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.77 1 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
        </>
      )}
    </svg>
  );
}

function LayoutIcon({ i }) {
  return (
    <svg viewBox="0 0 24 18" aria-hidden="true">
      <rect x="1" y="1" width="22" height="16" rx="3" fill="none" stroke="currentColor" strokeWidth="1.5" />
      {i === 0 ? (
        <>
          <rect x="4" y="4" width="11" height="8" rx="1" fill="currentColor" opacity=".35" />
          <circle cx="17.5" cy="12.5" r="2.6" fill="currentColor" />
        </>
      ) : i === 1 ? (
        <>
          <rect x="3.5" y="5" width="9" height="8" rx="1" fill="currentColor" opacity=".35" />
          <rect x="14" y="5" width="6.5" height="8" rx="1.2" fill="currentColor" />
        </>
      ) : i === 2 ? (
        <circle cx="12" cy="8" r="4" fill="currentColor" />
      ) : (
        <rect x="4" y="4" width="16" height="10" rx="1" fill="currentColor" opacity=".35" />
      )}
    </svg>
  );
}

function SettingsViewReplica({
  activeTabId = 'identity',
  roleMode = 'admin',
  tierMode = 'pro',
  toggleOn = true,
  stepperVal = 15,
  showUnsaved = false,
  pressSave = false,
  showUpgradeModal = false,
  deviceRevoked = false,
}) {
  const rank = { basic: 0, advanced: 1, pro: 2 };
  const pillList =
    roleMode === 'assistant'
      ? []
      : roleMode === 'doctor'
      ? [
          { id: 'doctor_profile', label: 'Edit Profile · Dr. Harish', tier: 'basic' },
          ...HORIZONTAL_TABS.filter((c) => c.docVisible && !(tierMode === 'basic' && c.id === 'custom_rx')),
        ]
      : HORIZONTAL_TABS;

  const effectiveTab = activeTabId === 'doctor_profile' ? 'quotas' : activeTabId;

  return (
    <div className="sv-shell">
      <div className="sv-window-bar">
        <div className="sv-dots"><i /><i /><i /></div>
        <div className="sv-brand-crumb">
          <img src="/images/healthsync-logo.png" alt="HealthSync" />
          <b>HealthSync Clinic</b>
          <span>·</span>
          <small>SettingsView.tsx</small>
        </div>
        <span className="sv-badge-role">
          {roleMode === 'admin' ? 'Admin 1000' : roleMode === 'doctor' ? 'Doctor 1401' : 'Assistant 1004'} · {tierMode.toUpperCase()}
        </span>
      </div>

      {roleMode === 'assistant' ? (
        <div className="sv-body sv-assistant-center">
          <div className="sv-gate-card">
            <div className="sv-gate-ico">🔒</div>
            <h4>Settings Gated for Assistant (1004)</h4>
            <p>Reception &amp; Triage staff access Queue, Walk-ins &amp; Assistant Desk only. Settings requires Doctor (1401) or Admin (1000) login.</p>
          </div>
        </div>
      ) : (
        <div className="sv-body">
          <div className="sv-cat-bar">
            {pillList.map((cat) => {
              const isActive = cat.id === activeTabId;
              const isLocked = rank[tierMode] < rank[cat.tier];
              return (
                <div
                  key={cat.id}
                  className={
                    'sv-cat-pill ' +
                    (isActive ? 'active ' : '') +
                    (isLocked ? 'locked ' : '')
                  }
                >
                  <i className="sv-cat-dot" />
                  <span>{cat.label}</span>
                  {isLocked && <em className="sv-lock-ico">🔒</em>}
                </div>
              );
            })}
          </div>

          {effectiveTab === 'security' ? (
            <div className="sv-sec-stack">
              <div className="sv-grid-2">
                <div className="sv-card">
                  <div className="sv-card-top">
                    <div>
                      <span className="sv-num">01</span>
                      <h4>Session Timeout, Audit Log &amp; RLS Mode</h4>
                    </div>
                    <span className="sv-pill-rule">Control Rule</span>
                  </div>
                  <p>Configure idle Session Timeout (15–120 mins), Audit Log Granularity, and RLS Enforce Mode.</p>
                  <div className="sv-card-foot">
                    <div className="sv-text-input">Timeout: 30m · Audit: Standard · RLS: Strict</div>
                  </div>
                </div>

                <div className="sv-card">
                  <div className="sv-card-top">
                    <div>
                      <span className="sv-num">02</span>
                      <h4>Enable PWA Offline Asset Caching</h4>
                    </div>
                    <span className="sv-pill-set">Setting</span>
                  </div>
                  <p>Toggles offline service-worker asset caching on this clinic workstation.</p>
                  <div className="sv-card-foot">
                    <div className="sv-toggle-row">
                      <span>Enabled</span>
                      <div className="sv-switch on"><i /></div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="sv-devices-box">
                <div className="sv-dev-header">
                  <div>
                    <h4>Plan &amp; Active PIN Devices ({tierMode.toUpperCase()} Plan)</h4>
                    <p>
                      {tierMode === 'basic'
                        ? '1 concurrent device per PIN (single-device lock).'
                        : tierMode === 'advanced'
                        ? 'Up to 3 simultaneous devices per PIN (Reception + Doctor + Pharmacy).'
                        : 'list_active_pin_sessions · Unlimited devices per PIN with Refresh & Force Logout.'}
                    </p>
                  </div>
                  {tierMode === 'pro' && <span className="sv-refresh-btn">Refresh Devices</span>}
                </div>
                <div className="sv-dev-table">
                  <div className="sv-dev-item">
                    <div>
                      <b>Windows · Chrome (Reception-01) • <span>ADMIN</span></b>
                      <small>Last active: 10:42:18 AM</small>
                    </div>
                    <span className="sv-dev-ok">Active</span>
                  </div>
                  {tierMode !== 'basic' && (
                    <div className="sv-dev-item">
                      <div>
                        <b>Windows · Edge (Cabin-01) • <span>DOCTOR</span></b>
                        <small>Last active: 10:42:29 AM</small>
                      </div>
                      {tierMode === 'pro' ? (
                        <span
                          className={'sv-force-btn ' + (deviceRevoked ? 'revoked' : '')}
                          style={{ transform: `scale(${pressSave ? 0.94 : 1})` }}
                        >
                          {deviceRevoked ? 'Session Revoked ✓' : 'Force Logout'}
                        </span>
                      ) : (
                        <span className="sv-dev-ok">Active (2/3)</span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : effectiveTab === 'whatsapp' ? (
            <div className="sv-grid-2">
              <div className="sv-card">
                <div className="sv-card-top">
                  <div><span className="sv-num">01</span><h4>Enable WhatsApp Auto-Responder</h4></div>
                  <span className="sv-pill-rule">Control Rule</span>
                </div>
                <p>Master ON/OFF switch for automated replies (still logs inbound messages when OFF).</p>
                <div className="sv-card-foot">
                  <div className="sv-toggle-row"><span>Enabled</span><div className="sv-switch on"><i /></div></div>
                </div>
              </div>
              <div className="sv-card">
                <div className="sv-card-top">
                  <div><span className="sv-num">02</span><h4>Keyword Triggers &amp; ?exp= TTL</h4></div>
                  <span className="sv-pill-set">Setting</span>
                </div>
                <p>Keywords starting flow (hi, book, appointment) &amp; Booking Link Expiry (hours).</p>
                <div className="sv-card-foot">
                  <div className="sv-text-input">hi, book, appointment · ?exp=24h · Reminder: 24,2,0.5</div>
                </div>
              </div>
              <div className="sv-card">
                <div className="sv-card-top">
                  <div><span className="sv-num">03</span><h4>Interactive Chatbot (Phase 2)</h4></div>
                  <span className="sv-pill-rule">Control Rule</span>
                </div>
                <p>Toggle Meta WhatsApp Cloud API webhook parsing + automated reminder lead time (1–24 hrs).</p>
                <div className="sv-card-foot">
                  <div className="sv-toggle-row"><span>Phase 2 Webhook Active · Lead: 2h</span><div className="sv-switch on"><i /></div></div>
                </div>
              </div>
              <div className="sv-card">
                <div className="sv-card-top">
                  <div><span className="sv-num">04</span><h4>Welcome &amp; Booking Link Template</h4></div>
                  <span className="sv-pill-set">Setting</span>
                </div>
                <p>Variables: {'{clinic_name}'}, {'{branch_name}'}, {'{booking_link}'}, {'{phone}'}, {'{address}'}.</p>
                <div className="sv-card-foot">
                  <div className="sv-text-input">Welcome to {'{clinic_name}'} ({'{branch_name}'})…</div>
                </div>
              </div>
            </div>
          ) : effectiveTab === 'branches' ? (
            <div className="sv-grid-2">
              <div className="sv-card">
                <div className="sv-card-top">
                  <div><span className="sv-num">01</span><h4>Add / Edit Branch &amp; Slug</h4></div>
                  <span className="sv-pill-set">Admin Only</span>
                </div>
                <p>Create branches with unique names, branch codes &amp; slugs ({tierMode === 'basic' ? '1 max' : tierMode === 'advanced' ? '2 max' : 'Unlimited'}).</p>
                <div className="sv-card-foot">
                  <div className="sv-text-input">Main Branch (AST-01) · Indiranagar (AST-02)</div>
                </div>
              </div>
              <div className="sv-card">
                <div className="sv-card-top">
                  <div><span className="sv-num">02</span><h4>Branch Code, Address &amp; Quota</h4></div>
                  <span className="sv-pill-set">Setting</span>
                </div>
                <p>Configure branch phone, physical address, logo, and per-branch daily quota inside Add/Edit Branch.</p>
                <div className="sv-card-foot">
                  <div className="sv-text-input">AST-02 · Indiranagar, BLR · Quota: 40</div>
                </div>
              </div>
              <div className="sv-card">
                <div className="sv-card-top">
                  <div><span className="sv-num">03</span><h4>Public Booking Link</h4></div>
                  <span className="sv-pill-rule">Copy URL</span>
                </div>
                <p>Per-branch patient online booking URL for clinic websites, QR stands, and WhatsApp.</p>
                <div className="sv-card-foot">
                  <div className="sv-upload-row">
                    <div><b>?clinic=healthsync-clinic</b><small>Copy Booking URL ready</small></div>
                    <span className="sv-change-pill">Copy URL</span>
                  </div>
                </div>
              </div>
              <div className="sv-card">
                <div className="sv-card-top">
                  <div><span className="sv-num">04</span><h4>Per-Branch Gateway PINs</h4></div>
                  <span className="sv-pill-rule">Control Rule</span>
                </div>
                <p>Isolate reception and queue records strictly per clinic branch location ID.</p>
                <div className="sv-card-foot">
                  <div className="sv-toggle-row"><span>Branch PIN Isolation Active</span><div className="sv-switch on"><i /></div></div>
                </div>
              </div>
            </div>
          ) : (
            <div className="sv-grid-2">
              <div className="sv-card">
                <div className="sv-card-top">
                  <div>
                    <span className="sv-num">01</span>
                    <h4>
                      {effectiveTab === 'pharmacy'
                        ? 'Auto-Deduct Stock on Sign-Off (FEFO)'
                        : effectiveTab === 'queue'
                        ? 'Automatic Queue Reordering'
                        : effectiveTab === 'custom_rx'
                        ? 'Field Coordinates JSON + Toggles'
                        : 'Require Doctor PIN & Quota Override'}
                    </h4>
                  </div>
                  <span className="sv-pill-rule">Control Rule</span>
                </div>
                <p>
                  {effectiveTab === 'pharmacy'
                    ? 'Deducts prescribed quantities in FEFO (First-Expired, First-Out) order + Restrict Out-of-Stock Prescribing.'
                    : effectiveTab === 'queue'
                    ? 'process_late_arrivals_and_unattended moves late patients past grace tolerance to next open slot.'
                    : effectiveTab === 'custom_rx'
                    ? 'Exact X/Y positioning for name, age, date, vitals, medicines, and signature on A4 pads.'
                    : 'Allow Emergency Quota Override + force Doctor PIN overlay with auto-lock timeout.'}
                </p>
                <div className="sv-card-foot">
                  <div className="sv-toggle-row">
                    <span>{toggleOn ? 'Enabled' : 'Disabled'}</span>
                    <div className={'sv-switch ' + (toggleOn ? 'on' : 'off')}><i /></div>
                  </div>
                </div>
              </div>

              <div className="sv-card">
                <div className="sv-card-top">
                  <div>
                    <span className="sv-num">02</span>
                    <h4>
                      {effectiveTab === 'pharmacy'
                        ? 'Low Stock Threshold & Currency (₹ / $)'
                        : effectiveTab === 'queue'
                        ? 'Late Arrival Tolerance (mins)'
                        : 'Default Slot Duration / Daily Quota'}
                    </h4>
                  </div>
                  <span className="sv-pill-set">Setting</span>
                </div>
                <p>
                  {effectiveTab === 'pharmacy'
                    ? 'Minimum units before Shortbook alert + Display Currency Symbol across fees and Pharmacy.'
                    : effectiveTab === 'queue'
                    ? 'Grace period before marking patient Late (+Xm) + Advance Booking Limit (days).'
                    : 'Branch daily quota & fallback clinic slot duration when doctor has no custom shift.'}
                </p>
                <div className="sv-card-foot">
                  <div className="sv-stepper-wrap">
                    <div className="sv-stepper">
                      <span>-</span>
                      <b>{stepperVal}</b>
                      <span>+</span>
                    </div>
                    <small>{effectiveTab === 'pharmacy' ? 'Threshold · ₹ Symbol' : 'Range: 5 – 60 mins'}</small>
                  </div>
                </div>
              </div>

              <div className="sv-card">
                <div className="sv-card-top">
                  <div>
                    <span className="sv-num">03</span>
                    <h4>
                      {effectiveTab === 'custom_rx'
                        ? 'Letterhead Image URL'
                        : effectiveTab === 'queue'
                        ? 'Live Queue Sorting Rule'
                        : 'Clinic Logo & Branch Logo URL'}
                    </h4>
                  </div>
                  <span className="sv-pill-rule">Control Rule</span>
                </div>
                <p>
                  {effectiveTab === 'custom_rx'
                    ? 'Background letterhead asset for digital/printed Rx previews + transparent print toggle.'
                    : effectiveTab === 'queue'
                    ? 'Sort waiting queue by scheduled_time, arrival_order, or vip_first.'
                    : 'Top-level brand logo & per-branch logo across Gateway, WhatsApp, and Rx headers.'}
                </p>
                <div className="sv-card-foot">
                  {effectiveTab === 'custom_rx' || effectiveTab === 'identity' ? (
                    <div className="sv-upload-row">
                      <div className="sv-logo-thumb">{effectiveTab === 'custom_rx' ? 'Rx' : 'HS'}</div>
                      <div>
                        <b>{effectiveTab === 'custom_rx' ? 'Letterhead Pad Uploaded' : 'HealthSync Master & Branch Logos'}</b>
                        <small>{effectiveTab === 'custom_rx' ? 'X/Y JSON Coordinates Active' : 'Used in Sidebar, Gateway & Rx'}</small>
                      </div>
                      <span className="sv-change-pill">Change</span>
                    </div>
                  ) : (
                    <div className="sv-select-box">
                      <span>scheduled_time · arrival_order · vip_first</span>
                      <b>⌄</b>
                    </div>
                  )}
                </div>
              </div>

              <div className="sv-card">
                <div className="sv-card-top">
                  <div>
                    <span className="sv-num">04</span>
                    <h4>
                      {roleMode === 'doctor'
                        ? 'Doctor Identity · Reg No · Availability'
                        : effectiveTab === 'pharmacy'
                        ? 'Restrict Out-of-Stock Prescribing'
                        : 'Address, Landmark & Rx Footer Notice'}
                    </h4>
                  </div>
                  <span className="sv-pill-set">Setting</span>
                </div>
                <p>
                  {roleMode === 'doctor'
                    ? 'Name, Specialization, Council Reg No, Contact Phone/Email, Daily Quota & active availability.'
                    : effectiveTab === 'pharmacy'
                    ? 'Blocks doctors from prescribing medicines that have 0 available branch stock.'
                    : 'Branch address, landmark directions & emergency footer disclaimer printed on prescriptions.'}
                </p>
                <div className="sv-card-foot">
                  <div className="sv-text-input">
                    {roleMode === 'doctor'
                      ? 'Dr. Harish Kumar · MD · Reg #KMC-44219 · Active'
                      : effectiveTab === 'pharmacy'
                      ? 'Strict FEFO & 0-Stock Block Enabled (Currency: ₹)'
                      : 'MG Road, Kochi · Near Pillar 612 · Emergency: 9400033158'}
                  </div>
                </div>
              </div>
            </div>
          )}

          {showUnsaved && (
            <div className="sv-sticky-save">
              <span>1 unsaved change</span>
              <div>
                <span className="sv-discard">Discard</span>
                <span className="sv-save-cta" style={{ transform: `scale(${pressSave ? 0.94 : 1})` }}>
                  Save Changes (1)
                </span>
              </div>
            </div>
          )}
        </div>
      )}

      {showUpgradeModal && (
        <div className="sv-modal-backdrop">
          <div className="sv-upgrade-modal">
            <div className="sv-um-head">
              <div className="sv-um-lock">🔒</div>
              <div>
                <span className="sv-um-badge">CURRENT PLAN: {tierMode.toUpperCase()}</span>
                <h4>Upgrade to {tierMode === 'basic' ? 'Advanced / Pro' : 'Pro'}</h4>
              </div>
            </div>
            <div className="sv-um-list">
              <div>✓ Auto-Deduct Stock (FEFO) &amp; Out-of-Stock Block</div>
              <div>✓ Multi-Branch Booking URLs &amp; Map Directions</div>
              <div>✓ Custom Rx Letterhead JSON &amp; WhatsApp Cloud IDs</div>
            </div>
            <div className="sv-um-foot">
              <span className="sv-um-close">Close</span>
              <span className="sv-um-cta">Upgrade: Call 9400033158</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Presenter({ style }) {
  return (
    <div className="presenter" style={style}>
      <img
        src="/images/doctor-presenter.jpg"
        alt="HealthSync medical presenter"
        style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: '50% 25%' }}
      />
    </div>
  );
}

function Pointer({ x, y, size = 24, opacity = 1 }) {
  return (
    <svg className="fake-pointer" viewBox="0 0 24 24" style={{ left: x - size / 6, top: y - size * 0.1375, width: size, height: size, opacity }}>
      <path d="m4 3 1 17 4-5 4 7 3-1.5-4-7 7-1Z" fill="#0F172A" stroke="white" strokeWidth="1.4" />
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
  let stops = [
    [0, 140, 58, 250],
    [1350, 520, 58, 900],
    [3100, 290, 198, 1300],
    [5200, 412, 396, 1500],
    [7100, 140, 58, 0],
  ];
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

const cursorAt = springTrack(cursorPath, 8400, [470, 3, 70]);
let lastFocus = [0.5, 0.5];
const zoomAt = springTrack((t) => {
  if (t >= 1150 && t <= 5900) {
    lastFocus = cursorAt(t).map((v, i) => clamp((v / [680, 425][i] - 0.22) / 0.55));
    return [1.4, ...lastFocus];
  }
  return [1, ...lastFocus];
}, 8400, [200, 2.25, 40]);

const rectStyle = ([left, top, width, height, borderRadius]) => ({ left, top, width, height, borderRadius });
function fit(pad) {
  let scale = Math.min((744 - pad * 2) / 680, (465 - pad * 2) / 425);
  return { left: (744 - 680 * scale) / 2, top: (465 - 425 * scale) / 2, width: 680 * scale, height: 425 * scale, scale };
}

function Screen({ frame, scale, children, animated = false, ...mockProps }) {
  const { scale: unused, ...frameStyle } = frame;
  return (
    <div className={'screen ' + (animated ? 'layout-transition' : '')} style={frameStyle}>
      <div
        style={{
          width: 680,
          height: 425,
          transform: `scale(${scale})`,
          transformOrigin: 'top left',
          transition: animated ? 'transform 650ms cubic-bezier(.65,0,.35,1)' : undefined,
        }}
      >
        <SettingsViewReplica {...mockProps} />
      </div>
      {children}
    </div>
  );
}

const captionLines = [
  'Assistant 1004: Settings hidden.',
  'Doctor 1401: Profile, Quotas, Shifts & Custom Rx.',
  'Admin 1000: Full Settings by plan tier.',
];
let captionClock = 350;
const words = captionLines.map((line) => {
  let w = line.split(' ').map((word) => {
    let start = captionClock;
    captionClock += 320;
    return { word, start };
  });
  captionClock += 450;
  return w;
});
sceneData[2][1] = Math.max(8800, words.at(-1).at(-1).start + 1700);

function Scene({ scene, t, pick }) {
  let pad = 42, zoom = 1, frame, scale, layout = 0, gateMode = 0;

  if (scene === 0) {
    let f = fit(42), [z, x, y] = zoomAt(t);
    zoom = Math.max(1, z);
    scale = f.scale * zoom;
    frame = {
      left: f.left + x * (1 - zoom) * f.width,
      top: f.top + y * (1 - zoom) * f.height,
      width: f.width * zoom,
      height: f.height * zoom,
      borderRadius: 12,
    };
  }
  if (scene === 1) {
    layout = pick ?? Math.min(3, Math.floor(t / 2300));
    frame = { ...rectStyle(layouts[layout][0]), opacity: layout === 2 ? 0 : 1 };
    scale = layouts[layout][0][2] / 680;
  }
  if (scene === 2 || scene === 3) {
    pad = scene === 2 ? 38 : 28;
    let f = fit(pad);
    scale = f.scale;
    frame = { ...f, borderRadius: 12 };
    gateMode = t < 2900 ? 0 : t < 5600 ? 1 : 2;
  }
  if (scene === 4) {
    let f = fit(36);
    scale = f.scale;
    frame = { ...f, borderRadius: 12 };
  }

  let f = fit(28);
  let area = { left: f.left + 12 * f.scale, top: f.top + 38 * f.scale, width: 656 * f.scale, height: 38 * f.scale };
  let line = words[Math.max(0, words.findLastIndex((ln) => ln[0].start <= t))];

  const s0Tab = t < 1350 ? 'identity' : 'pharmacy';
  const s1Tab = 'custom_rx';
  const roleForS2 = gateMode === 0 ? 'assistant' : gateMode === 1 ? 'doctor' : 'admin';
  const tierForS3 = gateMode === 0 ? 'basic' : gateMode === 1 ? 'advanced' : 'pro';

  const resolvedTab =
    scene === 0
      ? s0Tab
      : scene === 1
      ? s1Tab
      : scene === 2
      ? roleForS2 === 'doctor'
        ? 'doctor_profile'
        : 'identity'
      : scene === 3
      ? 'pharmacy'
      : 'security';

  const resolvedRole = scene === 2 ? roleForS2 : 'admin';
  const resolvedTier = scene === 3 ? tierForS3 : 'pro';

  return (
    <div className="recording" key={scene}>
      {/* Single steady clinic background across every scene — zero color flashing */}
      <div className="wallpaper clms-backdrop" />

      <Screen
        frame={frame}
        scale={scale}
        animated={scene === 1}
        activeTabId={resolvedTab}
        roleMode={resolvedRole}
        tierMode={resolvedTier}
        toggleOn={scene === 0 ? t > 3150 : true}
        stepperVal={scene === 0 && t > 3400 ? 20 : 15}
        showUnsaved={scene === 0 && t > 3150 && t < 5600}
        pressSave={scene === 0 ? t > 5150 && t < 5400 : scene === 4 && t > 2500 && t < 2750}
        showUpgradeModal={scene === 3 && resolvedTier === 'basic' && t > 1100}
        deviceRevoked={scene === 4 && t > 2750}
      />

      {scene === 0 && (
        <>
          <Pointer x={frame.left + cursorAt(t)[0] * scale} y={frame.top + cursorAt(t)[1] * scale} size={22 * zoom} />
          <div className="scene-label" style={{ opacity: zoom > 1.03 ? 1 : 0 }}>Auto focus {zoom.toFixed(1)}x</div>
        </>
      )}

      {scene === 1 && (
        <>
          <Presenter style={{ ...rectStyle(layouts[layout][1]), opacity: layout === 3 ? 0 : 1 }} />
          <div className="scene-label" key={layout}>{layoutNames[layout]}</div>
        </>
      )}

      {scene === 2 && (
        <>
          <Presenter style={{ right: 56, top: 56, width: 112, height: 112, borderRadius: 56 }} />
          <div className="captions">
            <div key={line[0].start}>
              {line.filter((w) => t >= w.start).map((w) => (
                <span
                  key={w.start}
                  style={{
                    opacity: clamp((t - w.start) / 250),
                    transform: `translateY(${(1 - clamp((t - w.start) / 250)) * 4}px) scale(${1 + 0.1 * Math.sin(clamp((t - w.start) / 250) * Math.PI)})`,
                  }}
                >
                  {w.word}
                </span>
              ))}
            </div>
          </div>
        </>
      )}

      {scene === 3 && (
        <>
          {resolvedTier === 'pro' && <div className="highlight" style={area} />}
          <div className="privacy-box" style={{ ...area, width: area.width * ease(t, 400, 1100) }} />
          <div className="privacy-toolbar" style={{ left: area.left + area.width / 2, top: area.top + area.height + 12, opacity: t >= 1000 ? 1 : 0 }}>
            {['Basic · 2 Docs', 'Advanced · Pharmacy', 'Pro · All 9 Tabs'].map((name, i) => (
              <span className={['basic', 'advanced', 'pro'].indexOf(resolvedTier) === i ? 'on' : ''} key={name}>{name}</span>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function Demo() {
  let [scene, setScene] = useState(0);
  let [t, setT] = useState(0);
  let [pick, setPick] = useState(null);
  let [scale, setScale] = useState(1);
  let [visible, setVisible] = useState(false);
  let [voiceOn, setVoiceOn] = useState(false);
  let [userMutedVoice, setUserMutedVoice] = useState(false);

  const ref = useRef(null);
  const elapsed = useRef(0);
  const manual = useRef(null);
  const tabs = useRef([]);
  const [indicator, setIndicator] = useState({ left: 6, width: 108 });

  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setScale(e.contentRect.width / 1040));
    ro.observe(ref.current);
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { rootMargin: '-15% 0px -15% 0px' });
    io.observe(ref.current);
    return () => {
      ro.disconnect();
      io.disconnect();
    };
  }, []);

  useEffect(() => {
    if (!visible) {
      setVoiceOn(false);
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    } else if (!userMutedVoice) {
      setVoiceOn(true);
    }
  }, [visible, userMutedVoice]);

  const spokenText = sceneData[scene][4];

  useEffect(() => {
    if (!visible || !voiceOn || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const speakCurrent = () => {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(spokenText);
      utter.rate = 1.02;
      utter.pitch = 1.0;
      utter.onend = () => {
        if (manual.current !== null) return;
        elapsed.current = 0;
        setT(0);
        setPick(null);
        setScene((s) => (s + 1) % 5);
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
  }, [visible, voiceOn, scene, spokenText]);

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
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
          if (!voiceOn && elapsed.current >= sceneData[scene][1]) {
            elapsed.current = 0;
            setScene((scene + 1) % 5);
            setPick(null);
          }
          setT(Math.min(elapsed.current, sceneData[scene][1]));
        }
      }
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [scene, visible, voiceOn]);

  useEffect(() => {
    const e = tabs.current[scene];
    if (e) setIndicator({ left: e.offsetLeft, width: e.offsetWidth });
  }, [scene, scale]);

  const select = (s) => {
    elapsed.current = 0;
    setT(0);
    manual.current = null;
    setPick(null);
    setScene(s);
  };
  const choose = (i) => {
    setPick(i);
    manual.current = performance.now();
  };
  const toggleVoice = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window && voiceOn) {
      window.speechSynthesis.cancel();
    }
    const next = !voiceOn;
    setUserMutedVoice(!next);
    setVoiceOn(next);
  };

  let active = pick ?? Math.min(3, Math.floor(t / 2300));

  return (
    <div className="demo" ref={ref}>
      <div className="stage">
        <button
          type="button"
          className={'stage-voice-toggle ' + (voiceOn ? 'active' : '')}
          onClick={toggleVoice}
          aria-pressed={voiceOn}
          title={voiceOn ? 'Mute voice explanation' : 'Play voice explanation'}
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

        <div className="canvas">
          <div className="design" style={{ transform: `scale(${scale})` }}>
            <Scene scene={scene} t={t} pick={pick} />
          </div>
        </div>

        {scene === 1 && (
          <div className="picker" key={scene}>
            {layoutNames.map((name, i) => (
              <button key={name} aria-label={name} title={name} aria-pressed={active === i} onClick={() => choose(i)}>
                <LayoutIcon i={i} />
                <span className="tooltip">{name}</span>
              </button>
            ))}
          </div>
        )}

        <div className="tabs">
          <span className="indicator" style={indicator}>
            <span style={{ width: `${Math.min(100, (t / sceneData[scene][1]) * 100)}%` }} />
          </span>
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
          <div className="badge"><span><Icon name="clap" /></span>Clinic Command Settings</div>
          <h1>Every clinic rule, tailored to each role</h1>
          <p>
            Manage branding, custom Rx pads, doctor shifts, queue sorting, WhatsApp rules, pharmacy safeguards, and <em>active PIN sessions</em> — scoped cleanly by role and plan.
          </p>
        </header>
        <Demo />
      </div>
    </section>
  );
}
