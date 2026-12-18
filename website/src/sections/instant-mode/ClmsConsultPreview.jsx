"use client";
import React, { useMemo, useState } from "react";

const BRANCHES = [
  { id: "main", name: "Main Branch · Indiranagar", code: "BLR-01", clinic: "Bharath Medguru" },
  { id: "north", name: "North Wing · Hebbal", code: "BLR-02", clinic: "Bharath Medguru" },
  { id: "city", name: "City Center · Jayanagar", code: "BLR-03", clinic: "Bharath Medguru" },
];

const INITIAL_DOCTORS = [
  { id: "d1", branch: "main", name: "Dr. Harish Kumar", spec: "General Medicine", cabin: "Cabin 01", quota: 30, active: true },
  { id: "d2", branch: "main", name: "Dr. Meera Nair", spec: "Pediatrics", cabin: "Cabin 02", quota: 25, active: true },
  { id: "d3", branch: "north", name: "Dr. Arjun Menon", spec: "Cardiology", cabin: "Cabin 01", quota: 20, active: true },
  { id: "d4", branch: "city", name: "Dr. Kavya Rao", spec: "Dermatology", cabin: "Cabin 03", quota: 25, active: true },
];

const INITIAL_QUEUE = [
  { id: "a1", branch: "main", token: "P014", name: "Ananya Menon", age: 28, gender: "Female", phone: "+91 98450 11234", time: "10:30 AM", date: "Today", status: "Waiting", source: "WhatsApp", doctorId: "d1", complaint: "Viral fever & sore throat" },
  { id: "a2", branch: "main", token: "P015", name: "Rahul Verma", age: 34, gender: "Male", phone: "+91 98801 44512", time: "10:45 AM", date: "Today", status: "Waiting", source: "Walk-in", doctorId: "d1", complaint: "Persistent cough (3 days)" },
  { id: "a3", branch: "main", token: "P016", name: "Sneha Iyer", age: 7, gender: "Female", phone: "+91 97412 88901", time: "11:00 AM", date: "Today", status: "In Progress", source: "WhatsApp", doctorId: "d2", complaint: "Pediatric checkup & immunization" },
  { id: "a4", branch: "main", token: "P013", name: "Vikram Shetty", age: 46, gender: "Male", phone: "+91 99002 33410", time: "10:00 AM", date: "Today", status: "Completed", source: "WhatsApp", doctorId: "d1", complaint: "BP follow-up & refill" },
  { id: "a5", branch: "north", token: "N008", name: "Priya Krishnan", age: 52, gender: "Female", phone: "+91 98452 77812", time: "10:30 AM", date: "Today", status: "Waiting", source: "WhatsApp", doctorId: "d3", complaint: "ECG review & chest wellness" },
  { id: "a6", branch: "city", token: "C005", name: "Rohan Deshmukh", age: 26, gender: "Male", phone: "+91 96321 55409", time: "11:15 AM", date: "Today", status: "Waiting", source: "Walk-in", doctorId: "d4", complaint: "Skin rash allergy" },
];

const INITIAL_STOCK = [
  { id: "m1", branch: "main", name: "Dolo 650mg", generic: "Paracetamol", batch: "B-2026", exp: "11/27", stock: 142, reorder: 30 },
  { id: "m2", branch: "main", name: "Cetzine 10mg", generic: "Cetirizine", batch: "C-104", exp: "08/27", stock: 18, reorder: 20 },
  { id: "m3", branch: "main", name: "Azithral 500", generic: "Azithromycin", batch: "A-091", exp: "05/27", stock: 8, reorder: 15 },
  { id: "m4", branch: "north", name: "Ecosprin 75", generic: "Aspirin", batch: "E-310", exp: "09/27", stock: 94, reorder: 25 },
  { id: "m5", branch: "city", name: "Allegra 120", generic: "Fexofenadine", batch: "F-112", exp: "10/27", stock: 12, reorder: 15 },
];

const NAV_ITEMS = [
  { id: "dashboard", label: "Dashboard" },
  { id: "assistant", label: "Assistant Desk" },
  { id: "queue", label: "Doctor Queue" },
  { id: "consultation", label: "Consultation" },
  { id: "pharmacy", label: "Pharmacy Stock" },
  { id: "logs", label: "Visit Logs" },
  { id: "analytics", label: "Analytics" },
  { id: "doctors", label: "Doctor Management" },
  { id: "settings", label: "Settings" },
];

function NavIcon({ id }) {
  const paths = {
    dashboard: "M3 3h7v9H3zM14 3h7v5h-7zM14 12h7v9h-7zM3 16h7v5H3z",
    assistant: "M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M8.5 7a4 4 0 1 0 0-8 4 4 0 0 0 0 8M20 8v6M23 11h-6",
    queue: "M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01",
    consultation: "M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z",
    pharmacy: "M10.5 20.5 19 12a4.95 4.95 0 1 0-7-7L3.5 13.5a4.95 4.95 0 1 0 7 7ZM8.5 8.5l7 7",
    logs: "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8ZM14 2v6h6M16 13H8M16 17H8",
    analytics: "M3 3v18h18M7 14l4-4 4 3 5-6",
    doctors: "M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M23 21v-2a4 4 0 0 0-3-3.87",
    settings: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z",
  };
  return (
    <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <path d={paths[id] || paths.dashboard} />
    </svg>
  );
}

function addMinutesToTimeLabel(timeLabel, mins) {
  const m = timeLabel.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!m) return timeLabel;
  let h = parseInt(m[1], 10);
  const min = parseInt(m[2], 10);
  const ampm = m[3].toUpperCase();
  if (ampm === "PM" && h !== 12) h += 12;
  if (ampm === "AM" && h === 12) h = 0;
  const total = (h * 60 + min + mins) % (24 * 60);
  const nh24 = Math.floor(total / 60);
  const nmin = total % 60;
  const nampm = nh24 >= 12 ? "PM" : "AM";
  const nh12 = nh24 % 12 || 12;
  return `${nh12}:${String(nmin).padStart(2, "0")} ${nampm}`;
}

export default function ClmsConsultPreview({ t = 0, onInteract, onReplay }) {
  const [autoTour, setAutoTour] = useState(true);
  const [branchId, setBranchId] = useState("main");
  const [role, setRole] = useState("Admin");
  const [authScreen, setAuthScreen] = useState("app"); // "branch" | "pin" | "app"
  const [pinInput, setPinInput] = useState("1234");
  const [pinError, setPinError] = useState("");
  const [doctorPinUnlocked, setDoctorPinUnlocked] = useState(false);
  const [doctorPinModal, setDoctorPinModal] = useState({ open: false, targetApptId: null });
  const [doctorPinCode, setDoctorPinCode] = useState("1234");

  const [nav, setNav] = useState("dashboard");
  const [search, setSearch] = useState("");
  const [doctorFilter, setDoctorFilter] = useState("all");
  const [dateFilter, setDateFilter] = useState("Today");

  const [appointments, setAppointments] = useState(INITIAL_QUEUE);
  const [stock, setStock] = useState(INITIAL_STOCK);
  const [doctors, setDoctors] = useState(INITIAL_DOCTORS);
  const [activeApptId, setActiveApptId] = useState("a1");

  const [walkInOpen, setWalkInOpen] = useState(false);
  const [walkInForm, setWalkInForm] = useState({ name: "", age: "32", gender: "Male", phone: "+91 98450 ", doctorId: "d1", time: "11:30 AM" });
  const [rescheduleTarget, setRescheduleTarget] = useState(null);
  const [rescheduleForm, setRescheduleForm] = useState({ doctorId: "d1", reason: "Doctor Delay", delay: 15, newTime: "10:45 AM", pullNext: true });
  const [toast, setToast] = useState("");

  const touch = () => {
    setAutoTour(false);
    onInteract?.();
  };
  const notify = (msg) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? "" : cur)), 2600);
  };

  // Automated walkthrough state driven by `t` (0..14000ms) when autoTour is active
  const tourState = useMemo(() => {
    if (!autoTour) return null;
    if (t < 1800) {
      return {
        authScreen: "branch",
        nav: "dashboard",
        pinLen: 0,
        rxPrinted: false,
        doctorPinOpen: false,
        rescheduleOpen: false,
        cursor: { x: 560, y: 295, click: t > 1400 },
      };
    }
    if (t < 3400) {
      const pinLen = Math.min(4, Math.max(1, Math.floor((t - 1800) / 280) + 1));
      return {
        authScreen: "pin",
        nav: "dashboard",
        pinLen,
        rxPrinted: false,
        doctorPinOpen: false,
        rescheduleOpen: false,
        cursor: { x: 560, y: 295, click: t > 3050 },
      };
    }
    if (t < 5800) {
      return {
        authScreen: "app",
        nav: "dashboard",
        pinLen: 4,
        rxPrinted: false,
        doctorPinOpen: false,
        rescheduleOpen: false,
        cursor: { x: 515, y: 215, click: t > 5400 },
      };
    }
    if (t < 8000) {
      return {
        authScreen: "app",
        nav: "queue",
        pinLen: 4,
        rxPrinted: false,
        doctorPinOpen: false,
        rescheduleOpen: false,
        cursor: { x: 710, y: 128, click: t > 7600 },
      };
    }
    if (t < 9600) {
      return {
        authScreen: "app",
        nav: "queue",
        pinLen: 4,
        rxPrinted: false,
        doctorPinOpen: true,
        rescheduleOpen: false,
        cursor: { x: 472, y: 288, click: t > 9200 },
      };
    }
    if (t < 11800) {
      const rxPrinted = t >= 10800;
      return {
        authScreen: "app",
        nav: "consultation",
        pinLen: 4,
        rxPrinted,
        doctorPinOpen: false,
        rescheduleOpen: false,
        cursor: { x: 690, y: 74, click: t >= 10750 && t <= 11200 },
      };
    }
    return {
      authScreen: "app",
      nav: "assistant",
      pinLen: 4,
      rxPrinted: true,
      doctorPinOpen: false,
      rescheduleOpen: t >= 12300,
      cursor: { x: 590, y: 132, click: t >= 12250 && t <= 12650 },
    };
  }, [autoTour, t]);

  const effectiveAuthScreen = tourState ? tourState.authScreen : authScreen;
  const effectiveNav = tourState ? tourState.nav : nav;
  const effectivePinInput = tourState ? "1234".slice(0, tourState.pinLen) : pinInput;
  const effectiveDoctorPinOpen = tourState ? tourState.doctorPinOpen : doctorPinModal.open;
  const effectiveDoctorPinCode = tourState ? "1234".slice(0, Math.min(4, Math.max(1, Math.floor((t - 8000) / 260) + 1))) : doctorPinCode;

  const currentBranch = BRANCHES.find((b) => b.id === branchId) || BRANCHES[0];
  const branchDoctors = useMemo(() => doctors.filter((d) => d.branch === branchId), [doctors, branchId]);
  const branchAppointments = useMemo(() => {
    const base = appointments.filter((a) => a.branch === branchId);
    if (!tourState?.rxPrinted) return base;
    return base.map((a) => (a.id === "a1" ? { ...a, status: "Completed" } : a));
  }, [appointments, branchId, tourState]);
  const branchStock = useMemo(() => {
    const base = stock.filter((s) => s.branch === branchId);
    if (!tourState?.rxPrinted) return base;
    return base.map((m, idx) => (idx < 2 ? { ...m, stock: Math.max(0, m.stock - 5) } : m));
  }, [stock, branchId, tourState]);

  const doctorMap = useMemo(() => Object.fromEntries(doctors.map((d) => [d.id, d])), [doctors]);

  const filteredAppointments = useMemo(() => {
    return branchAppointments.filter((a) => {
      if (doctorFilter !== "all" && a.doctorId !== doctorFilter) return false;
      if (dateFilter !== "All" && a.date !== dateFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const hit =
          a.name.toLowerCase().includes(q) ||
          a.phone.toLowerCase().includes(q) ||
          String(a.age).includes(q) ||
          a.token.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [branchAppointments, doctorFilter, dateFilter, search]);

  const stats = useMemo(() => {
    const waiting = branchAppointments.filter((a) => a.status === "Waiting" || a.status === "In Progress").length;
    const completed = branchAppointments.filter((a) => a.status === "Completed").length;
    const waCount = branchAppointments.filter((a) => a.source === "WhatsApp").length;
    const walkInCount = branchAppointments.filter((a) => a.source === "Walk-in").length;
    const totalStock = branchStock.reduce((acc, s) => acc + s.stock, 0);
    return { total: branchAppointments.length, completed, waiting, totalStock, waCount, walkInCount };
  }, [branchAppointments, branchStock]);

  const openConsultFor = (apptId) => {
    touch();
    if (!doctorPinUnlocked) {
      setDoctorPinModal({ open: true, targetApptId: apptId });
      return;
    }
    setActiveApptId(apptId);
    setNav("consultation");
  };

  const handleNavClick = (id) => {
    touch();
    if (id === "consultation" && !doctorPinUnlocked) {
      setDoctorPinModal({ open: true, targetApptId: activeApptId });
      return;
    }
    setNav(id);
  };

  const handleBranchChange = (nextBranchId) => {
    touch();
    setBranchId(nextBranchId);
    setDoctorFilter("all");
    const firstDoc = doctors.find((d) => d.branch === nextBranchId);
    if (firstDoc) setWalkInForm((f) => ({ ...f, doctorId: firstDoc.id }));
    const firstAppt = appointments.find((a) => a.branch === nextBranchId);
    if (firstAppt) setActiveApptId(firstAppt.id);
  };

  const openReschedule = (appt) => {
    touch();
    setRescheduleTarget(appt);
    setRescheduleForm({
      doctorId: appt.doctorId,
      reason: "Doctor Delay",
      delay: 15,
      newTime: addMinutesToTimeLabel(appt.time, 15),
      pullNext: true,
    });
  };

  const submitReschedule = () => {
    if (!rescheduleTarget) return;
    touch();
    setAppointments((prev) => {
      const nextWaiting = rescheduleForm.pullNext
        ? prev.find(
            (a) =>
              a.branch === branchId &&
              a.id !== rescheduleTarget.id &&
              a.doctorId === rescheduleTarget.doctorId &&
              a.status === "Waiting"
          )
        : null;
      return prev.map((a) => {
        if (a.id === rescheduleTarget.id) {
          return {
            ...a,
            doctorId: rescheduleForm.doctorId,
            time: rescheduleForm.newTime,
            status: "Waiting",
            reason: rescheduleForm.reason,
          };
        }
        if (nextWaiting && a.id === nextWaiting.id) {
          return { ...a, time: rescheduleTarget.time };
        }
        return a;
      });
    });
    notify(`Rescheduled ${rescheduleTarget.token} to ${rescheduleForm.newTime}`);
    setRescheduleTarget(null);
  };

  const cancelAppointment = (appt) => {
    touch();
    setAppointments((prev) => prev.map((a) => (a.id === appt.id ? { ...a, status: "Cancelled" } : a)));
    notify(`Cancelled ${appt.token} (${appt.name})`);
  };

  const submitWalkIn = (e) => {
    e.preventDefault();
    touch();
    if (!walkInForm.name.trim()) return;
    const nextNo = branchAppointments.length + 14;
    const newAppt = {
      id: `w-${Date.now()}`,
      branch: branchId,
      token: `P0${nextNo}`,
      name: walkInForm.name.trim(),
      age: parseInt(walkInForm.age, 10) || 30,
      gender: walkInForm.gender,
      phone: walkInForm.phone.trim() || "+91 98450 00000",
      time: walkInForm.time,
      date: "Today",
      status: "Waiting",
      source: "Walk-in",
      doctorId: walkInForm.doctorId || branchDoctors[0]?.id || "d1",
      complaint: "Walk-in consultation",
    };
    setAppointments((prev) => [newAppt, ...prev]);
    setWalkInOpen(false);
    setWalkInForm((f) => ({ ...f, name: "" }));
    notify(`Registered ${newAppt.name} (${newAppt.token})`);
  };

  const completeConsultation = (appt) => {
    touch();
    setAppointments((prev) => prev.map((a) => (a.id === appt.id ? { ...a, status: "Completed" } : a)));
    setStock((prev) =>
      prev.map((m, idx) => (m.branch === branchId && idx < 2 ? { ...m, stock: Math.max(0, m.stock - 5) } : m))
    );
    notify(`Rx Printed & FEFO deducted for ${appt.token}`);
  };

  // Split-screen Branch Selection & 4-digit Security PIN Auth Experience
  if (effectiveAuthScreen !== "app") {
    return (
      <div className="clms-shell clms-auth-split" onMouseDown={touch}>
        <div className="clms-auth-left">
          <video autoPlay loop muted playsInline src="/gateway-video.mp4" />
          <div className="clms-auth-overlay">
            <span className="clms-auth-pill">HealthSync CLMS</span>
            <h4>Zero-chaos queues, Doctor PIN security &amp; FEFO pharmacy.</h4>
            <p>Branch-isolated clinical workstations for modern multi-doctor clinics.</p>
          </div>
        </div>
        <div className="clms-auth-right">
          <div className="clms-auth-brand">
            <img src="/images/healthsync-logo.png" alt="HealthSync" />
            <div>
              <strong>HealthSync</strong>
              <span>{currentBranch.clinic}</span>
            </div>
          </div>

          {effectiveAuthScreen === "branch" ? (
            <div className="clms-auth-card">
              <h5>Select Clinic Branch</h5>
              <p>Choose your branch workstation to continue.</p>
              <label>
                Branch Location
                <select value={branchId} onChange={(e) => handleBranchChange(e.target.value)}>
                  {BRANCHES.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.code})
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                className="clms-btn-primary"
                onClick={() => {
                  touch();
                  setPinError("");
                  setAuthScreen("pin");
                }}
              >
                Continue
              </button>
            </div>
          ) : (
            <div className="clms-auth-card">
              <h5>Enter Security PIN</h5>
              <p>{currentBranch.name}</p>
              <label>
                4-Digit Security PIN <small>(Demo: 1234)</small>
                <input
                  type="password"
                  maxLength={4}
                  value={effectivePinInput}
                  onChange={(e) => {
                    touch();
                    setPinError("");
                    setPinInput(e.target.value.replace(/\D/g, "").slice(0, 4));
                  }}
                  placeholder="••••"
                  className="clms-pin-input"
                />
              </label>
              {pinError && <div className="clms-err">{pinError}</div>}
              <button
                type="button"
                className="clms-btn-primary"
                onClick={() => {
                  touch();
                  if (pinInput.length === 4) {
                    setAuthScreen("app");
                    notify(`Unlocked ${currentBranch.name}`);
                  } else {
                    setPinError("Enter a 4-digit PIN (e.g. 1234).");
                  }
                }}
              >
                Verify PIN
              </button>
              <button
                type="button"
                className="clms-btn-ghost"
                onClick={() => {
                  touch();
                  setAuthScreen("branch");
                }}
              >
                ← Back to Branches
              </button>
            </div>
          )}
        </div>
        {tourState && (
          <>
            <svg className="clms-cursor" style={{ transform: `translate(${tourState.cursor.x}px, ${tourState.cursor.y}px)` }} width="17" height="24" viewBox="0 0 17 24">
              <path d="M3 2v17l4-4 3 7 3-1-3-7h6z" stroke="white" strokeWidth="2" fill="black" />
            </svg>
            {tourState.cursor.click && (
              <i className="clms-click-ring" style={{ left: tourState.cursor.x - 10, top: tourState.cursor.y - 10 }} />
            )}
          </>
        )}
      </div>
    );
  }

  const activeConsultAppt =
    branchAppointments.find((a) => a.id === activeApptId) || branchAppointments[0];
  const effectiveRescheduleTarget = tourState?.rescheduleOpen ? branchAppointments[1] || branchAppointments[0] : rescheduleTarget;
  const effectiveRescheduleForm = tourState?.rescheduleOpen
    ? { doctorId: "d1", reason: "Doctor Delay", delay: 15, newTime: "11:00 AM", pullNext: true }
    : rescheduleForm;

  return (
    <div className="clms-shell" onMouseDown={touch}>
      <aside className="clms-sidebar">
        <div className="clms-brand">
          <img src="/images/healthsync-logo.png" alt="HealthSync" />
          <div>
            <strong>HealthSync</strong>
            <small>{currentBranch.clinic}</small>
          </div>
        </div>

        <nav className="clms-nav">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={effectiveNav === item.id ? "active" : ""}
              onClick={() => handleNavClick(item.id)}
            >
              <NavIcon id={item.id} />
              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="clms-side-foot">
          <div className="clms-user">
            <div>
              <strong>Dr. Harish</strong>
              <span>{role}</span>
            </div>
            <em>{role}</em>
          </div>
          <div className="clms-side-actions">
            <button type="button" onClick={() => { touch(); setAuthScreen("pin"); }}>
              Lock
            </button>
            <button type="button" onClick={() => { touch(); setAuthScreen("branch"); }}>
              Logout
            </button>
          </div>
        </div>
      </aside>

      <div className="clms-main">
        <div className="clms-topbar">
          <div className="clms-top-left">
            <strong>CLMS Worklist</strong>
            <select
              aria-label="Select branch"
              value={branchId}
              onChange={(e) => handleBranchChange(e.target.value)}
            >
              {BRANCHES.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          <input
            type="search"
            className="clms-search"
            placeholder="Search patient (name, phone, age)..."
            value={search}
            onChange={(e) => {
              touch();
              setSearch(e.target.value);
              if (e.target.value.trim() && nav === "dashboard") setNav("queue");
            }}
          />

          <div className="clms-top-right">
            {autoTour ? (
              <span className="clms-live-tour">● Live Tour</span>
            ) : (
              <button
                type="button"
                className="clms-btn-sm"
                onClick={() => {
                  setAutoTour(true);
                  onReplay?.();
                }}
              >
                ▶ Replay
              </button>
            )}
            <button
              type="button"
              className="clms-btn-outline"
              onClick={() => {
                touch();
                setAuthScreen("branch");
              }}
              title="Preview Split-Screen Branch & PIN Lock"
            >
              Branch / PIN
            </button>
            <span className="clms-admin-pill">{role}</span>
            <button
              type="button"
              className="clms-btn-exit"
              onClick={() => {
                touch();
                setAuthScreen("pin");
              }}
            >
              Exit
            </button>
          </div>
        </div>

        <div className="clms-body">
          {effectiveNav === "dashboard" && (
            <div className="clms-dash">
              <div className="clms-kpis">
                <div className="clms-kpi">
                  <span>Today&apos;s Patients</span>
                  <strong>{stats.total}</strong>
                  <small>{currentBranch.code}</small>
                </div>
                <div className="clms-kpi">
                  <span>Completed Consultations</span>
                  <strong>{stats.completed}</strong>
                  <small>Signed Rx</small>
                </div>
                <div className="clms-kpi">
                  <span>Waiting in Queue</span>
                  <strong className="blue">{stats.waiting}</strong>
                  <small>Live tokens</small>
                </div>
                <div className="clms-kpi">
                  <span>Pharmacy Stock</span>
                  <strong>{stats.totalStock}</strong>
                  <small>FEFO units</small>
                </div>
              </div>

              <div className="clms-dash-grid">
                <div className="clms-card">
                  <div className="clms-card-head">
                    <div>
                      <h6>Manage Patients</h6>
                      <p>Register walk-ins or open live consultation queue</p>
                    </div>
                    <span className="clms-badge-blue">Live Desk</span>
                  </div>
                  <div className="clms-ops-banner">
                    <div>
                      <strong>{currentBranch.name}</strong>
                      <span>
                        {stats.waCount} WhatsApp · {stats.walkInCount} Walk-in today
                      </span>
                    </div>
                    <div className="clms-btn-row">
                      <button type="button" className="clms-btn-primary" onClick={() => setWalkInOpen(true)}>
                        + Register Walk-in
                      </button>
                      <button type="button" className="clms-btn-outline" onClick={() => setNav("queue")}>
                        Full Queue
                      </button>
                    </div>
                  </div>

                  <div className="clms-telemetry">
                    <div className="clms-tel-head">
                      <span>Chamber Telemetry</span>
                      <em>Cabin 01 Active · Avg 11m</em>
                    </div>
                    <div className="clms-tel-bars">
                      {[42, 65, 58, 82, 74, 90, 68].map((h, i) => (
                        <div key={i} className="clms-bar-col">
                          <i style={{ height: `${h}%` }} />
                          <small>{["9a", "10a", "11a", "12p", "2p", "4p", "6p"][i]}</small>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="clms-card">
                  <div className="clms-card-head">
                    <div>
                      <h6>Patient Intake Overview</h6>
                      <p>WhatsApp Bot vs Walk-in split</p>
                    </div>
                  </div>
                  <div className="clms-intake-stats">
                    <div>
                      <span>WhatsApp</span>
                      <strong>{stats.waCount}</strong>
                    </div>
                    <div>
                      <span>Walk-in</span>
                      <strong>{stats.walkInCount}</strong>
                    </div>
                  </div>
                  <div className="clms-split-bar">
                    <i
                      style={{
                        width: `${stats.total ? Math.round((stats.waCount / stats.total) * 100) : 50}%`,
                      }}
                    />
                  </div>
                  <ul className="clms-mini-list">
                    {branchAppointments.slice(0, 3).map((a) => (
                      <li key={a.id}>
                        <b>{a.token}</b>
                        <span>{a.name}</span>
                        <small>{a.source}</small>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}

          {effectiveNav === "queue" && (
            <div className="clms-card">
              <div className="clms-toolbar">
                <h6>Doctor Consultation Queue</h6>
                <div className="clms-filters">
                  <select value={doctorFilter} onChange={(e) => setDoctorFilter(e.target.value)}>
                    <option value="all">All Doctors</option>
                    {branchDoctors.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                  <select value={dateFilter} onChange={(e) => setDateFilter(e.target.value)}>
                    <option value="Today">Today</option>
                    <option value="All">All Dates</option>
                  </select>
                </div>
              </div>
              <div className="clms-table-wrap">
                <table className="clms-table">
                  <thead>
                    <tr>
                      <th>Token</th>
                      <th>Patient</th>
                      <th>Time</th>
                      <th>Source</th>
                      <th>Doctor</th>
                      <th>Status</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {filteredAppointments.map((a) => (
                      <tr key={a.id}>
                        <td>
                          <b>{a.token}</b>
                        </td>
                        <td>
                          <strong>{a.name}</strong>
                          <small>
                            {a.age}y · {a.gender} · {a.phone}
                          </small>
                        </td>
                        <td>{a.time}</td>
                        <td>
                          <span className={`clms-pill ${a.source === "WhatsApp" ? "wa" : "walk"}`}>{a.source}</span>
                        </td>
                        <td>{doctorMap[a.doctorId]?.name || "Doctor"}</td>
                        <td>
                          <span className={`clms-status ${a.status.toLowerCase().replace(/\s+/g, "-")}`}>
                            {a.status}
                          </span>
                        </td>
                        <td>
                          <button type="button" className="clms-btn-sm" onClick={() => openConsultFor(a.id)}>
                            Consult
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {effectiveNav === "assistant" && (
            <div className="clms-card">
              <div className="clms-toolbar">
                <div className="clms-doc-pills">
                  <button
                    type="button"
                    className={doctorFilter === "all" ? "active" : ""}
                    onClick={() => setDoctorFilter("all")}
                  >
                    All Doctors
                  </button>
                  {branchDoctors.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      className={doctorFilter === d.id ? "active" : ""}
                      onClick={() => setDoctorFilter(d.id)}
                    >
                      {d.name}
                    </button>
                  ))}
                </div>
                <button type="button" className="clms-btn-primary" onClick={() => setWalkInOpen(true)}>
                  + Register Walk-in
                </button>
              </div>
              <div className="clms-table-wrap">
                <table className="clms-table">
                  <thead>
                    <tr>
                      <th>Token</th>
                      <th>Patient Info</th>
                      <th>Slot</th>
                      <th>Doctor</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredAppointments.map((a) => (
                      <tr key={a.id}>
                        <td>
                          <b>{a.token}</b>
                        </td>
                        <td>
                          <strong>{a.name}</strong>
                          <small>
                            {a.age}y {a.gender} · {a.phone}
                          </small>
                        </td>
                        <td>{a.time}</td>
                        <td>{doctorMap[a.doctorId]?.name}</td>
                        <td>
                          <span className={`clms-status ${a.status.toLowerCase().replace(/\s+/g, "-")}`}>
                            {a.status}
                          </span>
                        </td>
                        <td className="clms-actions-cell">
                          <button type="button" className="clms-btn-outline" onClick={() => openReschedule(a)}>
                            Reschedule
                          </button>
                          {a.status !== "Cancelled" && (
                            <button type="button" className="clms-btn-danger" onClick={() => cancelAppointment(a)}>
                              Cancel
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {effectiveNav === "consultation" && activeConsultAppt && (
            <div className="clms-card">
              <div className="clms-card-head">
                <div>
                  <h6>
                    {activeConsultAppt.token} · {activeConsultAppt.name} ({activeConsultAppt.age}y {activeConsultAppt.gender})
                  </h6>
                  <p>
                    {doctorMap[activeConsultAppt.doctorId]?.name} · {activeConsultAppt.complaint}
                  </p>
                </div>
                <button
                  type="button"
                  className="clms-btn-primary"
                  onClick={() => completeConsultation(activeConsultAppt)}
                >
                  {activeConsultAppt.status === "Completed" ? "✓ Rx Printed" : "Complete & Print Rx"}
                </button>
              </div>
              <table className="clms-table">
                <thead>
                  <tr>
                    <th>Medicine</th>
                    <th>Dosage</th>
                    <th>FEFO Batch</th>
                    <th>Live Stock</th>
                  </tr>
                </thead>
                <tbody>
                  {branchStock.map((m) => (
                    <tr key={m.id}>
                      <td>
                        <strong>{m.name}</strong>
                        <small>{m.generic}</small>
                      </td>
                      <td>1-0-1 · 5 Days</td>
                      <td>
                        {m.batch} (Exp {m.exp})
                      </td>
                      <td>
                        <span className={`clms-status ${m.stock <= m.reorder ? "waiting" : "completed"}`}>
                          {m.stock} units
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {effectiveNav === "pharmacy" && (
            <div className="clms-card">
              <div className="clms-card-head">
                <div>
                  <h6>Pharmacy Stock · FEFO Inventory</h6>
                  <p>Branch-isolated batches &amp; Shortbook PO reorder alerts</p>
                </div>
              </div>
              <table className="clms-table">
                <thead>
                  <tr>
                    <th>Medicine</th>
                    <th>Batch</th>
                    <th>Expiry</th>
                    <th>Stock</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {branchStock.map((m) => (
                    <tr key={m.id}>
                      <td>
                        <strong>{m.name}</strong>
                        <small>{m.generic}</small>
                      </td>
                      <td>{m.batch}</td>
                      <td>{m.exp}</td>
                      <td>{m.stock}</td>
                      <td>
                        <span className={`clms-status ${m.stock <= m.reorder ? "waiting" : "completed"}`}>
                          {m.stock <= m.reorder ? "Low · Shortbook PO" : "In Stock"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {effectiveNav === "logs" && (
            <div className="clms-card">
              <div className="clms-card-head">
                <div>
                  <h6>Visit Logs</h6>
                  <p>Audit trail of consultations, reschedules &amp; cancellations</p>
                </div>
              </div>
              <table className="clms-table">
                <thead>
                  <tr>
                    <th>Token</th>
                    <th>Patient</th>
                    <th>Doctor</th>
                    <th>Source</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {branchAppointments.map((a) => (
                    <tr key={a.id}>
                      <td>
                        <b>{a.token}</b>
                      </td>
                      <td>{a.name}</td>
                      <td>{doctorMap[a.doctorId]?.name}</td>
                      <td>{a.source}</td>
                      <td>
                        <span className={`clms-status ${a.status.toLowerCase().replace(/\s+/g, "-")}`}>
                          {a.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {effectiveNav === "analytics" && (
            <div className="clms-card">
              <div className="clms-card-head">
                <div>
                  <h6>Clinic Analytics · {currentBranch.name}</h6>
                  <p>Daily patient intake &amp; booking channel split</p>
                </div>
              </div>
              <div className="clms-kpis">
                <div className="clms-kpi">
                  <span>WhatsApp Share</span>
                  <strong className="blue">
                    {stats.total ? Math.round((stats.waCount / stats.total) * 100) : 0}%
                  </strong>
                  <small>{stats.waCount} bookings</small>
                </div>
                <div className="clms-kpi">
                  <span>Walk-in Share</span>
                  <strong>{stats.total ? Math.round((stats.walkInCount / stats.total) * 100) : 0}%</strong>
                  <small>{stats.walkInCount} registrations</small>
                </div>
                <div className="clms-kpi">
                  <span>Completion Rate</span>
                  <strong>{stats.total ? Math.round((stats.completed / stats.total) * 100) : 0}%</strong>
                  <small>{stats.completed} done</small>
                </div>
              </div>
            </div>
          )}

          {effectiveNav === "doctors" && (
            <div className="clms-card">
              <div className="clms-card-head">
                <div>
                  <h6>Doctor Management</h6>
                  <p>Branch-allocated doctors, cabins &amp; daily quotas</p>
                </div>
              </div>
              <table className="clms-table">
                <thead>
                  <tr>
                    <th>Doctor</th>
                    <th>Specialty</th>
                    <th>Cabin</th>
                    <th>Quota</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {branchDoctors.map((d) => (
                    <tr key={d.id}>
                      <td>
                        <strong>{d.name}</strong>
                      </td>
                      <td>{d.spec}</td>
                      <td>{d.cabin}</td>
                      <td>{d.quota}/day</td>
                      <td>
                        <button
                          type="button"
                          className={`clms-status ${d.active ? "completed" : "cancelled"}`}
                          onClick={() =>
                            setDoctors((prev) =>
                              prev.map((x) => (x.id === d.id ? { ...x, active: !x.active } : x))
                            )
                          }
                        >
                          {d.active ? "Active" : "Paused"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {effectiveNav === "settings" && (
            <div className="clms-card">
              <div className="clms-card-head">
                <div>
                  <h6>CLMS Settings &amp; Access Role</h6>
                  <p>Switch active role or test branch/PIN security</p>
                </div>
              </div>
              <div className="clms-settings-grid">
                <label>
                  Active Role
                  <select value={role} onChange={(e) => setRole(e.target.value)}>
                    <option value="Admin">Admin</option>
                    <option value="Assistant">Assistant</option>
                    <option value="Doctor">Doctor</option>
                  </select>
                </label>
                <label>
                  Doctor Consultation Chart Lock
                  <button
                    type="button"
                    className="clms-btn-outline"
                    onClick={() => setDoctorPinUnlocked((v) => !v)}
                  >
                    {doctorPinUnlocked ? "PIN Unlocked (Click to Lock)" : "PIN Locked (1234)"}
                  </button>
                </label>
              </div>
            </div>
          )}
        </div>
      </div>

      {effectiveRescheduleTarget && (
        <div className="clms-modal-backdrop" onClick={() => setRescheduleTarget(null)}>
          <div className="clms-modal" onClick={(e) => e.stopPropagation()}>
            <div className="clms-modal-head">
              <h6>
                Reschedule · {effectiveRescheduleTarget.name} ({effectiveRescheduleTarget.token})
              </h6>
              <small>Current slot: {effectiveRescheduleTarget.time}</small>
            </div>
            <div className="clms-modal-body">
              <label>
                Assign / Reassign Doctor
                <select
                  value={effectiveRescheduleForm.doctorId}
                  onChange={(e) => setRescheduleForm((f) => ({ ...f, doctorId: e.target.value }))}
                >
                  {branchDoctors.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Reschedule Reason
                <select
                  value={effectiveRescheduleForm.reason}
                  onChange={(e) => setRescheduleForm((f) => ({ ...f, reason: e.target.value }))}
                >
                  <option>Patient Late</option>
                  <option>Doctor Delay</option>
                  <option>Emergency</option>
                  <option>New Slot</option>
                </select>
              </label>
              <div className="clms-delay-row">
                {[15, 20, 30, 45, 60].map((m) => (
                  <button
                    key={m}
                    type="button"
                    className={effectiveRescheduleForm.delay === m ? "active" : ""}
                    onClick={() =>
                      setRescheduleForm((f) => ({
                        ...f,
                        delay: m,
                        newTime: addMinutesToTimeLabel(effectiveRescheduleTarget.time, m),
                      }))
                    }
                  >
                    +{m}m
                  </button>
                ))}
              </div>
              <label>
                New Appointment Time
                <input
                  value={effectiveRescheduleForm.newTime}
                  onChange={(e) => setRescheduleForm((f) => ({ ...f, newTime: e.target.value }))}
                />
              </label>
              <label className="clms-check">
                <input
                  type="checkbox"
                  checked={effectiveRescheduleForm.pullNext}
                  onChange={(e) => setRescheduleForm((f) => ({ ...f, pullNext: e.target.checked }))}
                />
                <span>Move next waiting patient into vacant slot</span>
              </label>
            </div>
            <div className="clms-modal-foot">
              <button type="button" className="clms-btn-outline" onClick={() => setRescheduleTarget(null)}>
                Cancel
              </button>
              <button type="button" className="clms-btn-primary" onClick={submitReschedule}>
                Confirm Reschedule
              </button>
            </div>
          </div>
        </div>
      )}

      {walkInOpen && (
        <div className="clms-modal-backdrop" onClick={() => setWalkInOpen(false)}>
          <form className="clms-modal" onSubmit={submitWalkIn} onClick={(e) => e.stopPropagation()}>
            <div className="clms-modal-head">
              <h6>Register Walk-in Patient</h6>
              <small>{currentBranch.name}</small>
            </div>
            <div className="clms-modal-body">
              <label>
                Patient Name
                <input
                  required
                  placeholder="e.g. Karthik Rao"
                  value={walkInForm.name}
                  onChange={(e) => setWalkInForm((f) => ({ ...f, name: e.target.value }))}
                />
              </label>
              <div className="clms-two-col">
                <label>
                  Age
                  <input
                    value={walkInForm.age}
                    onChange={(e) => setWalkInForm((f) => ({ ...f, age: e.target.value }))}
                  />
                </label>
                <label>
                  Gender
                  <select
                    value={walkInForm.gender}
                    onChange={(e) => setWalkInForm((f) => ({ ...f, gender: e.target.value }))}
                  >
                    <option>Male</option>
                    <option>Female</option>
                    <option>Other</option>
                  </select>
                </label>
              </div>
              <label>
                Assign Doctor
                <select
                  value={walkInForm.doctorId}
                  onChange={(e) => setWalkInForm((f) => ({ ...f, doctorId: e.target.value }))}
                >
                  {branchDoctors.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="clms-modal-foot">
              <button type="button" className="clms-btn-outline" onClick={() => setWalkInOpen(false)}>
                Close
              </button>
              <button type="submit" className="clms-btn-primary">
                Assign Token &amp; Register
              </button>
            </div>
          </form>
        </div>
      )}

      {effectiveDoctorPinOpen && (
        <div
          className="clms-modal-backdrop"
          onClick={() => setDoctorPinModal({ open: false, targetApptId: null })}
        >
          <div className="clms-modal" onClick={(e) => e.stopPropagation()}>
            <div className="clms-modal-head">
              <h6>Doctor Security Verification</h6>
              <small>Verify 4-digit PIN to open protected medical charts</small>
            </div>
            <div className="clms-modal-body">
              <label>
                Doctor PIN <small>(Demo: 1234)</small>
                <input
                  type="password"
                  maxLength={4}
                  value={effectiveDoctorPinCode}
                  onChange={(e) => setDoctorPinCode(e.target.value.replace(/\D/g, "").slice(0, 4))}
                  className="clms-pin-input"
                />
              </label>
            </div>
            <div className="clms-modal-foot">
              <button
                type="button"
                className="clms-btn-outline"
                onClick={() => setDoctorPinModal({ open: false, targetApptId: null })}
              >
                Cancel
              </button>
              <button
                type="button"
                className="clms-btn-primary"
                onClick={() => {
                  if (doctorPinCode.length === 4) {
                    setDoctorPinUnlocked(true);
                    if (doctorPinModal.targetApptId) setActiveApptId(doctorPinModal.targetApptId);
                    setDoctorPinModal({ open: false, targetApptId: null });
                    setNav("consultation");
                    notify("Doctor PIN verified");
                  }
                }}
              >
                Verify PIN
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && <div className="clms-toast">{toast}</div>}
      {tourState && (
        <>
          <svg className="clms-cursor" style={{ transform: `translate(${tourState.cursor.x}px, ${tourState.cursor.y}px)` }} width="17" height="24" viewBox="0 0 17 24">
            <path d="M3 2v17l4-4 3 7 3-1-3-7h6z" stroke="white" strokeWidth="2" fill="black" />
          </svg>
          {tourState.cursor.click && (
            <i className="clms-click-ring" style={{ left: tourState.cursor.x - 10, top: tourState.cursor.y - 10 }} />
          )}
        </>
      )}
    </div>
  );
}
