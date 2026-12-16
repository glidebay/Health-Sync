"use client";

import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  MessageSquare,
  Users,
  Stethoscope,
  PackageCheck,
  CheckCircle2,
} from "lucide-react";

const STAGES = [
  {
    id: "booking",
    label: "1. Patient Booking",
    icon: MessageSquare,
    title: "WhatsApp Bot & Online Slot Portal",
    summary:
      "Patients book from WhatsApp or your branch link in under 30 seconds. Slot-position tokens (P001, P002...) are assigned automatically without double-booking.",
    highlights: [
      "Respects weekly shifts, breaks, buffer time & holidays",
      "Sends instant digital appointment pass with live queue link",
      "Enforces daily consultation quota per doctor",
    ],
    badge: "WhatsApp + Web Portal",
  },
  {
    id: "reception",
    label: "2. Reception & Queue",
    icon: Users,
    title: "Assistant Desk & Emergency Override",
    summary:
      "Front desk manages walk-ins, late arrivals, reschedules, and Urgent emergency overrides that automatically shift subsequent waiting patients.",
    highlights: [
      "Configurable queue sorting: Scheduled Time, Arrival Order, or VIP First",
      "Automatic Late (+Xm) badges & one-click slot reallocation",
      "Real-time sync across every laptop in the clinic",
    ],
    badge: "Zero Paper Registers",
  },
  {
    id: "doctor",
    label: "3. Doctor Cabin & Print",
    icon: Stethoscope,
    title: "PIN-Protected Consultation & Silent Rx Print",
    summary:
      "Doctors see strictly their own patient queue, review visit history, prescribe only in-stock medicines, and print calibrated prescriptions silently.",
    highlights: [
      "PIN overlay with configurable auto-lock timeout",
      "Calibrated to print onto your clinic's pre-printed letterheads",
      "Automatic WhatsApp follow-up & next-visit reminders",
    ],
    badge: "Silent Windows Print",
  },
  {
    id: "pharmacy",
    label: "4. Pharmacy & PO ERP",
    icon: PackageCheck,
    title: "FEFO Dispensing, Shortbook, PO & GRN",
    summary:
      "Consultation sign-off deducts earliest-expiring batches atomically. Low-stock items flow straight into Purchase Orders, GRNs, and Expiry Returns.",
    highlights: [
      "Duplicate distributor invoice protection at database level",
      "Partial delivery tracking & batch-level expiry alerts",
      "Share POs directly to distributors via WhatsApp or Print",
    ],
    badge: "EcoGreen-Style Workflow",
  },
];

export function WorkflowShowcase() {
  const [activeId, setActiveId] = useState(STAGES[0].id);
  const current = STAGES.find((s) => s.id === activeId) || STAGES[0];
  const Icon = current.icon;

  return (
    <section
      id="workflow"
      className="py-20 sm:py-28 bg-gradient-to-b from-[#07090E] via-[#0B1120] to-[#07090E] border-y border-white/10"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <span className="text-xs font-bold uppercase tracking-widest text-emerald-400">
            Interactive Walkthrough
          </span>
          <h2 className="mt-2 text-3xl sm:text-5xl font-bold tracking-tight text-white">
            From WhatsApp &ldquo;Hi&rdquo; to Printed Rx &amp; Stock Sync.
          </h2>
        </div>

        {/* Animated Segmented Tabs */}
        <div className="flex flex-wrap justify-center gap-2 mb-10">
          {STAGES.map((stage) => {
            const TabIcon = stage.icon;
            const isActive = stage.id === activeId;
            return (
              <button
                key={stage.id}
                type="button"
                onClick={() => setActiveId(stage.id)}
                className={`relative px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition cursor-pointer ${
                  isActive ? "text-white" : "text-slate-400 hover:text-white"
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="workflowTabPill"
                    transition={{ type: "spring", stiffness: 320, damping: 28 }}
                    className="absolute inset-0 rounded-2xl bg-blue-600 shadow-lg shadow-blue-600/30"
                  />
                )}
                <TabIcon className="w-4 h-4 relative z-10" />
                <span className="relative z-10">{stage.label}</span>
              </button>
            );
          })}
        </div>

        {/* Animated Stage Card */}
        <AnimatePresence mode="wait">
          <motion.div
            key={current.id}
            initial={{ opacity: 0, y: 18, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.98 }}
            transition={{ duration: 0.28 }}
            className="max-w-4xl mx-auto rounded-3xl border border-white/15 bg-white/[0.04] p-7 sm:p-10 backdrop-blur-xl"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-blue-500/20 border border-blue-400/30 text-blue-300 flex items-center justify-center">
                  <Icon className="w-6 h-6" />
                </div>
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-blue-300">
                    {current.badge}
                  </span>
                  <h3 className="text-xl sm:text-2xl font-bold text-white">
                    {current.title}
                  </h3>
                </div>
              </div>
            </div>

            <p className="text-sm sm:text-base text-slate-300 leading-relaxed mb-6">
              {current.summary}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              {current.highlights.map((h) => (
                <div
                  key={h}
                  className="rounded-2xl border border-white/10 bg-black/25 p-4 flex items-start gap-2.5 text-xs text-slate-200 leading-relaxed"
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>{h}</span>
                </div>
              ))}
            </div>
          </motion.div>
        </AnimatePresence>
      </div>
    </section>
  );
}
