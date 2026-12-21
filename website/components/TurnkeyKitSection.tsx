"use client";

import React from "react";
import { motion } from "framer-motion";
import { Laptop, Printer, Database, Shield, Headphones, Check } from "lucide-react";

const KIT_ITEMS = [
  {
    icon: Laptop,
    title: "Pre-Configured Clinic Laptop",
    desc: "Delivered with HealthSync pre-configured, clinic-locked startup, BitLocker disk encryption, and standard user hardening.",
  },
  {
    icon: Printer,
    title: "Printer Included & Calibrated",
    desc: "Thermal token printer or A4 prescription printer pre-paired with silent printing so every Rx and token prints in 1 click.",
  },
  {
    icon: Database,
    title: "Master Data Ready on Day 1",
    desc: "Doctors, consultation fees, shifts, holidays, pharmacy medicine catalog, and supplier masters pre-loaded before handover.",
  },
  {
    icon: Shield,
    title: "Zero Cross-Clinic Leakage",
    desc: "No public clinic dropdowns, strict clinic/branch database isolation, Doctor PIN auto-lock, and full audit logging.",
  },
];

export function TurnkeyKitSection() {
  return (
    <section id="turnkey" className="py-20 sm:py-28">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            className="lg:col-span-5 space-y-5"
          >
            <span className="text-xs font-bold uppercase tracking-widest text-cyan-400">
              Complete Turnkey Delivery
            </span>
            <h2 className="text-3xl sm:text-5xl font-bold tracking-tight text-white">
              Unbox, power on, and start consulting.
            </h2>
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
              We don&apos;t just hand over software links. Every HealthSync
              turnkey package arrives configured with your clinic&apos;s hardware,
              printer calibration, master medicine list, and WhatsApp bot.
            </p>
            <ul className="space-y-2.5 text-sm text-slate-200 pt-2">
              {[
                "Works identically across modern desktop & tablet web browsers",
                "Dedicated Customer Support & Onboarding: 9400033158",
                "Automated cloud backups & instant multi-branch sync",
              ].map((line) => (
                <li key={line} className="flex items-center gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
                    <Check className="w-3 h-3" />
                  </span>
                  <span>{line}</span>
                </li>
              ))}
            </ul>

            <div className="pt-3">
              <a
                href="tel:+919400033158"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-white text-slate-950 font-bold text-xs sm:text-sm hover:bg-slate-200 transition"
              >
                <Headphones className="w-4 h-4 text-blue-600" />
                <span>Talk to Onboarding Team: 9400033158</span>
              </a>
            </div>
          </motion.div>

          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {KIT_ITEMS.map((item, idx) => {
              const Icon = item.icon;
              return (
                <motion.div
                  key={item.title}
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ delay: idx * 0.08 }}
                  whileHover={{ y: -4 }}
                  className="rounded-3xl border border-white/10 bg-white/[0.04] p-6 space-y-3"
                >
                  <div className="w-11 h-11 rounded-2xl bg-blue-500/15 border border-blue-400/25 text-blue-300 flex items-center justify-center">
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="text-lg font-bold text-white">{item.title}</h3>
                  <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                    {item.desc}
                  </p>
                </motion.div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
