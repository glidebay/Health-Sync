"use client";

import React from "react";
import { motion } from "framer-motion";
import {
  MessageSquare,
  Pill,
  ShieldCheck,
  Building2,
  ClipboardList,
  BarChart3,
} from "lucide-react";

const CARDS = [
  {
    span: "lg:col-span-7",
    icon: MessageSquare,
    accent: "from-emerald-500/20 to-teal-500/5 border-emerald-400/20 text-emerald-300",
    tag: "Patient Automation",
    title: "Multi-Branch WhatsApp Bot & Digital Tickets",
    desc: "Patients send Hi to pick a doctor, date, and slot in seconds. Instant QR/Token pass links, turn-proximity alerts, doctor delay broadcasts, and follow-up reminders.",
    metrics: ["Zero double-booking", "Family-safe profiles", "Auto turn alerts"],
  },
  {
    span: "lg:col-span-5",
    icon: ShieldCheck,
    accent: "from-blue-500/20 to-indigo-500/5 border-blue-400/20 text-blue-300",
    tag: "Medical-Grade Security",
    title: "Doctor PIN Lock & Strict Isolation",
    desc: "Clinic-locked Windows startup, Doctor PIN auto-lock timers, PostgreSQL RLS isolation, and granular audit logs.",
    metrics: ["No cross-clinic leaks", "Role-locked queues"],
  },
  {
    span: "lg:col-span-5",
    icon: ClipboardList,
    accent: "from-amber-500/20 to-orange-500/5 border-amber-400/20 text-amber-300",
    tag: "EcoGreen-Style ERP",
    title: "Purchase Orders, GRN & Returns",
    desc: "Shortbook reorder alerts, WhatsApp/Print POs, supplier invoice duplicate guards, partial deliveries, and batch expiry returns.",
    metrics: ["PO → GRN → Batch", "GST & PTR Margin"],
  },
  {
    span: "lg:col-span-7",
    icon: Pill,
    accent: "from-cyan-500/20 to-sky-500/5 border-cyan-400/20 text-cyan-300",
    tag: "FEFO Pharmacy",
    title: "Atomic Consultation Sign-Off & Stock Deduction",
    desc: "Earliest-expiring batches are automatically dispensed on prescription sign-off in a single atomic transaction, with out-of-stock safeguards.",
    metrics: ["FEFO Batch Tracking", "Low-stock alerts", "CSV Master Import"],
  },
  {
    span: "lg:col-span-6",
    icon: Building2,
    accent: "from-purple-500/20 to-fuchsia-500/5 border-purple-400/20 text-purple-300",
    tag: "Multi-Branch Control",
    title: "Shifts, Holidays, Quotas & Emergency Shift",
    desc: "Per-branch slot duration, break buffers, holiday calendar, and Urgent override that automatically shifts waiting slots forward.",
    metrics: ["Slot-position tokens", "Branch-scoped settings"],
  },
  {
    span: "lg:col-span-6",
    icon: BarChart3,
    accent: "from-rose-500/20 to-pink-500/5 border-rose-400/20 text-rose-300",
    tag: "Live Analytics",
    title: "Real-Time Revenue, Intake & Consultation Insights",
    desc: "Track hourly peak loads, Walk-in vs WhatsApp ratio, pharmacy valuation, and doctor performance across every branch.",
    metrics: ["Live WebSockets", "Multi-currency ready"],
  },
];

export function BentoFeatures() {
  return (
    <section id="features" className="py-20 sm:py-28 relative">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          className="max-w-2xl mb-12"
        >
          <span className="text-xs font-bold uppercase tracking-widest text-blue-400">
            Unified Architecture
          </span>
          <h2 className="mt-2 text-3xl sm:text-5xl font-bold tracking-tight text-white">
            Every clinic department, synchronized in real time.
          </h2>
        </motion.div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {CARDS.map((card, i) => {
            const Icon = card.icon;
            return (
              <motion.div
                key={card.title}
                initial={{ opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.15 }}
                transition={{ duration: 0.5, delay: i * 0.06 }}
                whileHover={{ y: -4 }}
                className={`${card.span} rounded-3xl border bg-gradient-to-br ${card.accent} p-6 sm:p-8 backdrop-blur-md transition-shadow hover:shadow-2xl hover:shadow-black/40`}
              >
                <div className="flex items-center justify-between mb-5">
                  <div className="w-11 h-11 rounded-2xl bg-white/10 border border-white/10 flex items-center justify-center">
                    <Icon className="w-5 h-5" />
                  </div>
                  <span className="text-[11px] font-semibold uppercase tracking-wider px-3 py-1 rounded-full bg-white/10 text-white/90">
                    {card.tag}
                  </span>
                </div>
                <h3 className="text-xl sm:text-2xl font-bold text-white">
                  {card.title}
                </h3>
                <p className="mt-2.5 text-sm text-slate-300 leading-relaxed">
                  {card.desc}
                </p>
                <div className="mt-5 flex flex-wrap gap-2">
                  {card.metrics.map((m) => (
                    <span
                      key={m}
                      className="text-[11px] font-medium px-3 py-1 rounded-full border border-white/15 bg-black/25 text-slate-200"
                    >
                      {m}
                    </span>
                  ))}
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
