"use client";

import React from "react";
import { motion } from "framer-motion";
import { Download, Monitor, ShieldCheck, Printer, Phone, Globe } from "lucide-react";

interface DownloadSectionProps {
  onOpenLegal: (tab: "privacy" | "terms") => void;
}

const WINDOWS_DOWNLOAD_URL =
  process.env.NEXT_PUBLIC_WINDOWS_DOWNLOAD_URL ||
  "/downloads/HealthSync-Setup-0.1.0.exe";

const WEB_APP_URL =
  process.env.NEXT_PUBLIC_WEB_APP_URL || "https://healthsync-amber.vercel.app";

export function DownloadSection({ onOpenLegal }: DownloadSectionProps) {
  return (
    <section id="download" className="py-20 sm:py-28">
      <div className="max-w-5xl mx-auto px-4 sm:px-6">
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          className="relative rounded-3xl border border-blue-400/30 bg-gradient-to-br from-blue-600/20 via-[#0E1629] to-emerald-500/10 p-8 sm:p-12 overflow-hidden shadow-2xl"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center relative z-10">
            <div className="lg:col-span-7 space-y-4">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/20 border border-blue-400/30 text-blue-300 text-xs font-semibold">
                <Monitor className="w-3.5 h-3.5" />
                <span>Windows 10 / 11 (64-bit) Desktop App</span>
              </div>

              <h2 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
                Download HealthSync for Windows
              </h2>

              <p className="text-sm text-slate-300 leading-relaxed">
                Hardened Electron desktop installer with single-instance lock,
                clinic-locked startup, silent thermal &amp; A4 Rx printing, and
                real-time cloud sync.
              </p>

              <div className="flex flex-wrap gap-4 pt-1 text-xs text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  Sandboxed &amp; DevTools Locked
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Printer className="w-4 h-4 text-blue-400" />
                  Direct Silent Printing
                </span>
              </div>

              <p className="text-[11px] text-slate-400 pt-2">
                By downloading, you agree to our{" "}
                <button
                  type="button"
                  onClick={() => onOpenLegal("terms")}
                  className="text-blue-300 underline hover:text-white cursor-pointer"
                >
                  Terms &amp; Conditions
                </button>{" "}
                and{" "}
                <button
                  type="button"
                  onClick={() => onOpenLegal("privacy")}
                  className="text-blue-300 underline hover:text-white cursor-pointer"
                >
                  Privacy Policy
                </button>
                .
              </p>
            </div>

            <div className="lg:col-span-5 flex flex-col gap-3">
              <motion.a
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                href={WINDOWS_DOWNLOAD_URL}
                download
                className="w-full py-4 px-6 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-sm flex items-center justify-center gap-2.5 shadow-xl shadow-blue-600/35 transition"
              >
                <Download className="w-4 h-4" />
                <span>Download Windows Installer (.exe)</span>
              </motion.a>

              <a
                href={WEB_APP_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-3.5 px-6 rounded-2xl border border-white/15 bg-white/5 hover:bg-white/10 text-slate-200 font-semibold text-xs flex items-center justify-center gap-2 transition"
              >
                <Globe className="w-4 h-4 text-cyan-300" />
                <span>Open Browser Portal</span>
              </a>

              <a
                href="tel:+919400033158"
                className="w-full py-3 px-6 rounded-2xl border border-emerald-400/25 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 font-semibold text-xs flex items-center justify-center gap-2 transition"
              >
                <Phone className="w-3.5 h-3.5" />
                <span>Need Setup Help? Call 9400033158</span>
              </a>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
