"use client";

import React, { useRef } from "react";
import { motion, useScroll, useTransform } from "framer-motion";
import {
  Download,
  PhoneCall,
  ShieldCheck,
  Printer,
  MessageSquare,
  Sparkles,
  CheckCircle2,
  ArrowRight,
} from "lucide-react";

export function HeroSection() {
  const containerRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start start", "end start"],
  });

  const mockupY = useTransform(scrollYProgress, [0, 1], [0, 70]);
  const mockupRotate = useTransform(scrollYProgress, [0, 1], [0, -2.5]);

  return (
    <section
      ref={containerRef}
      className="relative pt-32 pb-20 sm:pt-40 sm:pb-28 overflow-hidden mesh-bg"
    >
      {/* Ambient Animated Orbs */}
      <motion.div
        animate={{ scale: [1, 1.12, 1], opacity: [0.35, 0.55, 0.35] }}
        transition={{ duration: 8, repeat: Infinity, ease: "easeInOut" }}
        className="pointer-events-none absolute -top-24 left-1/4 w-96 h-96 rounded-full bg-blue-600/20 blur-[120px]"
      />
      <motion.div
        animate={{ scale: [1.1, 0.95, 1.1], opacity: [0.25, 0.45, 0.25] }}
        transition={{ duration: 10, repeat: Infinity, ease: "easeInOut" }}
        className="pointer-events-none absolute top-32 right-1/5 w-80 h-80 rounded-full bg-emerald-500/15 blur-[110px]"
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 relative z-10">
        <div className="text-center max-w-4xl mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-blue-400/25 bg-blue-500/10 text-blue-300 text-xs font-semibold mb-6"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Ready-to-Use Clinic Laptop + Printer + Cloud OS</span>
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 22 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, delay: 0.08 }}
            className="text-4xl sm:text-6xl lg:text-7xl font-extrabold tracking-tight text-white leading-[1.05]"
          >
            Run Your Entire Clinic{" "}
            <span className="bg-gradient-to-r from-blue-400 via-cyan-300 to-emerald-400 bg-clip-text text-transparent">
              in Motion.
            </span>
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, delay: 0.16 }}
            className="mt-6 text-base sm:text-xl text-slate-300 max-w-2xl mx-auto leading-relaxed"
          >
            WhatsApp appointment booking, live token queues, Doctor PIN-locked
            consultation, calibrated A4/thermal printing, and FEFO
            pharmacy &amp; Purchase Orders — ready on the Web.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, delay: 0.24 }}
            className="mt-9 flex flex-col sm:flex-row items-center justify-center gap-4"
          >
            <a
              href="https://healthsync-amber.vercel.app"
              target="_blank"
              rel="noopener noreferrer"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 px-7 py-4 rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-semibold text-sm shadow-2xl shadow-blue-600/35 transition group"
            >
              <span>Open Web Portal</span>
              <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
            </a>
            <a
              href="tel:+919400033158"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 px-7 py-4 rounded-2xl border border-white/15 bg-white/5 hover:bg-white/10 text-white font-semibold text-sm transition"
            >
              <PhoneCall className="w-4 h-4 text-emerald-400" />
              <span>Book Demo / Support: 9400033158</span>
            </a>
          </motion.div>

          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.4 }}
            className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-slate-400"
          >
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              Pre-loaded Master Data
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Printer className="w-3.5 h-3.5 text-blue-400" />
              Silent Rx &amp; Token Printer Ready
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-cyan-400" />
              Strict Clinic Isolation &amp; RLS
            </span>
          </motion.div>
        </div>

        {/* Floating Parallax Product Stage */}
        <motion.div
          style={{ y: mockupY, rotateX: mockupRotate }}
          initial={{ opacity: 0, y: 40, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.85, delay: 0.28, type: "spring", stiffness: 90 }}
          className="mt-14 sm:mt-18 max-w-5xl mx-auto"
        >
          <div className="rounded-3xl border border-white/15 bg-gradient-to-b from-white/[0.08] to-white/[0.02] p-2 sm:p-3 shadow-2xl shadow-blue-950/60 backdrop-blur-xl">
            <div className="rounded-2xl bg-[#0D1322] border border-white/10 p-5 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
              {/* Left Live Queue Preview */}
              <div className="lg:col-span-7 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                      Live Clinic Telemetry
                    </span>
                  </div>
                  <span className="text-[11px] px-2.5 py-1 rounded-full bg-blue-500/15 text-blue-300 border border-blue-400/20">
                    Cloud Web Portal + Live Sync
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  {[
                    { label: "Active Token", val: "P014", color: "text-blue-400" },
                    { label: "WhatsApp Bookings", val: "84%", color: "text-emerald-400" },
                    { label: "Avg Rx Print", val: "0.4s", color: "text-cyan-300" },
                  ].map((stat) => (
                    <div
                      key={stat.label}
                      className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5"
                    >
                      <div className="text-[11px] text-slate-400">{stat.label}</div>
                      <div className={`text-xl sm:text-2xl font-bold mt-1 ${stat.color}`}>
                        {stat.val}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="space-y-2.5">
                  {[
                    { tok: "P014", name: "Ananya Menon", src: "WhatsApp Bot", status: "In Cabin" },
                    { tok: "P015", name: "Rahul Nair", src: "Online Portal", status: "Waiting • 04:20 PM" },
                    { tok: "P031", name: "Emergency Walk-In", src: "Urgent Override", status: "Priority Top" },
                  ].map((row, idx) => (
                    <motion.div
                      key={row.tok}
                      initial={{ opacity: 0, x: -16 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: 0.5 + idx * 0.12 }}
                      className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.03] px-4 py-2.5 text-xs"
                    >
                      <div className="flex items-center gap-3">
                        <span className="font-bold text-blue-300 tabular-nums">{row.tok}</span>
                        <span className="font-semibold text-white">{row.name}</span>
                        <span className="hidden sm:inline text-slate-400">· {row.src}</span>
                      </div>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-semibold ${
                          idx === 0
                            ? "bg-emerald-500/20 text-emerald-300"
                            : idx === 2
                              ? "bg-rose-500/20 text-rose-300"
                              : "bg-slate-700/60 text-slate-300"
                        }`}
                      >
                        {row.status}
                      </span>
                    </motion.div>
                  ))}
                </div>
              </div>

              {/* Right Interactive Cards */}
              <div className="lg:col-span-5 space-y-3.5">
                <motion.div
                  whileHover={{ y: -3 }}
                  className="rounded-2xl border border-emerald-400/25 bg-emerald-500/10 p-4 space-y-2"
                >
                  <div className="flex items-center gap-2 text-emerald-300 text-xs font-semibold">
                    <MessageSquare className="w-4 h-4" />
                    <span>24/7 WhatsApp Auto-Booking</span>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Patients book slots, receive digital token tickets, and get
                    automated turn &amp; follow-up alerts with zero staff effort.
                  </p>
                </motion.div>

                <motion.div
                  whileHover={{ y: -3 }}
                  className="rounded-2xl border border-blue-400/25 bg-blue-500/10 p-4 space-y-2"
                >
                  <div className="flex items-center gap-2 text-blue-300 text-xs font-semibold">
                    <Printer className="w-4 h-4" />
                    <span>1-Click Silent Printer Bridge</span>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Pre-calibrated A4 prescription pads and thermal token receipts
                    print directly without browser dialog interruptions.
                  </p>
                </motion.div>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
