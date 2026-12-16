"use client";

import React from "react";
import { motion, useScroll, useSpring } from "framer-motion";
import { Download, Phone, HeartPulse } from "lucide-react";

interface NavbarProps {
  onOpenLegal: (tab: "privacy" | "terms") => void;
}

export function Navbar({ onOpenLegal }: NavbarProps) {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 180,
    damping: 30,
    restDelta: 0.001,
  });

  return (
    <header className="fixed top-0 inset-x-0 z-50">
      <motion.div
        className="h-[2px] bg-gradient-to-r from-blue-500 via-cyan-400 to-emerald-400 origin-left"
        style={{ scaleX }}
      />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-3">
        <nav className="rounded-2xl border border-white/10 bg-[#0B0F19]/80 backdrop-blur-xl px-4 sm:px-6 py-3 flex items-center justify-between gap-4 shadow-2xl shadow-black/40">
          <a href="#" className="flex items-center gap-2.5 shrink-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 flex items-center justify-center shadow-lg shadow-blue-600/30">
              <HeartPulse className="w-5 h-5 text-white" />
            </div>
            <div>
              <span className="font-bold text-base tracking-tight text-white">
                HealthSync
              </span>
              <span className="hidden sm:inline-block ml-2 text-[10px] font-semibold uppercase tracking-widest px-2 py-0.5 rounded-full bg-blue-500/15 text-blue-300 border border-blue-400/20">
                CLMS ERP
              </span>
            </div>
          </a>

          <div className="hidden md:flex items-center gap-7 text-xs font-medium text-slate-300">
            <a href="#features" className="hover:text-white transition">
              Platform
            </a>
            <a href="#workflow" className="hover:text-white transition">
              Workflow
            </a>
            <a href="#turnkey" className="hover:text-white transition">
              Turnkey Kit
            </a>
            <a href="#download" className="hover:text-white transition">
              Windows App
            </a>
            <button
              type="button"
              onClick={() => onOpenLegal("privacy")}
              className="hover:text-white transition cursor-pointer"
            >
              Privacy
            </button>
          </div>

          <div className="flex items-center gap-2.5">
            <a
              href="tel:+919400033158"
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 text-xs font-semibold text-slate-200 transition"
            >
              <Phone className="w-3.5 h-3.5 text-emerald-400" />
              <span>9400033158</span>
            </a>
            <a
              href="#download"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white shadow-lg shadow-blue-600/30 transition"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download</span>
            </a>
          </div>
        </nav>
      </div>
    </header>
  );
}
