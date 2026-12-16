"use client";

import React from "react";
import { HeartPulse, Phone, MessageSquare, Download } from "lucide-react";

interface FooterProps {
  onOpenLegal: (tab: "privacy" | "terms") => void;
}

export function Footer({ onOpenLegal }: FooterProps) {
  return (
    <footer className="border-t border-white/10 bg-[#05070B] py-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-8">
        <div className="space-y-2">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center">
              <HeartPulse className="w-4 h-4 text-white" />
            </div>
            <span className="font-bold text-white text-base">HealthSync</span>
          </div>
          <p className="text-xs text-slate-400 max-w-sm">
            Complete Clinic, WhatsApp Booking &amp; Pharmacy Operating System —
            available as a pre-configured Windows Desktop App &amp; Cloud Web Portal.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-5 text-xs text-slate-300">
          <a
            href="#download"
            className="inline-flex items-center gap-1.5 hover:text-white transition"
          >
            <Download className="w-3.5 h-3.5 text-blue-400" />
            <span>Windows App</span>
          </a>
          <button
            type="button"
            onClick={() => onOpenLegal("privacy")}
            className="hover:text-white transition cursor-pointer"
          >
            Privacy Policy
          </button>
          <button
            type="button"
            onClick={() => onOpenLegal("terms")}
            className="hover:text-white transition cursor-pointer"
          >
            Terms &amp; Conditions
          </button>
          <a
            href="tel:+919400033158"
            className="inline-flex items-center gap-1.5 text-emerald-400 font-semibold hover:underline"
          >
            <Phone className="w-3.5 h-3.5" />
            <span>Support: 9400033158</span>
          </a>
          <a
            href="https://wa.me/919400033158"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-emerald-400 font-semibold hover:underline"
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>WhatsApp Support</span>
          </a>
        </div>
      </div>
    </footer>
  );
}
