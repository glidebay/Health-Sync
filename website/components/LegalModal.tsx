"use client";

import React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, ShieldCheck, FileText, Phone } from "lucide-react";

interface LegalModalProps {
  isOpen: boolean;
  activeTab: "privacy" | "terms";
  onChangeTab: (tab: "privacy" | "terms") => void;
  onClose: () => void;
}

export function LegalModal({
  isOpen,
  activeTab,
  onChangeTab,
  onClose,
}: LegalModalProps) {
  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4"
        >
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.97 }}
            className="w-full max-w-2xl max-h-[85vh] rounded-3xl border border-slate-200 bg-white text-slate-700 shadow-2xl flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="px-6 py-4 border-b border-slate-200 bg-slate-50/80 flex items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onChangeTab("privacy")}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer ${
                    activeTab === "privacy"
                      ? "bg-[#111] text-white shadow-xs"
                      : "bg-white border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-100"
                  }`}
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Privacy Policy</span>
                </button>
                <button
                  type="button"
                  onClick={() => onChangeTab("terms")}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer ${
                    activeTab === "terms"
                      ? "bg-[#111] text-white shadow-xs"
                      : "bg-white border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-100"
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Terms &amp; Conditions</span>
                </button>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-lg hover:bg-slate-200/70 flex items-center justify-center text-slate-500 hover:text-slate-900 cursor-pointer transition"
                aria-label="Close legal modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Content */}
            <div className="p-6 overflow-y-auto space-y-4 text-xs sm:text-sm text-slate-600 leading-relaxed">
              {activeTab === "privacy" ? (
                <>
                  <h3 className="text-lg font-bold text-[#111]">
                    HealthSync Privacy Policy
                  </h3>
                  <p>
                    HealthSync is designed for medical clinics and pharmacies with
                    strict tenant and branch isolation. Your clinic owns 100% of
                    its patient, prescription, appointment, and inventory records.
                  </p>
                  <ul className="list-disc pl-5 space-y-2 [&_strong]:text-slate-900">
                    <li>
                      <strong>Multi-Clinic Isolation:</strong> Every clinic and
                      branch is scoped by unique identifiers and PostgreSQL
                      Row-Level Security. No clinic can view or list another
                      clinic&apos;s data.
                    </li>
                    <li>
                      <strong>Desktop &amp; Local Cache Privacy:</strong> The
                      Windows application runs in a sandboxed container with
                      DevTools disabled in production. Offline caching is limited
                      strictly to static UI assets — patient and prescription data
                      are never stored in unencrypted browser caches.
                    </li>
                    <li>
                      <strong>Role &amp; PIN Access:</strong> Doctor queues and
                      clinical notes are gated by Doctor PINs with configurable
                      inactivity auto-lock and audit logging.
                    </li>
                    <li>
                      <strong>Zero Third-Party Ad Tracking:</strong> HealthSync
                      never sells, shares, or uses patient data for advertising.
                    </li>
                  </ul>
                </>
              ) : (
                <>
                  <h3 className="text-lg font-bold text-[#111]">
                    HealthSync Terms &amp; Conditions
                  </h3>
                  <p>
                    By installing the HealthSync Windows Desktop Application or
                    accessing the HealthSync web portal, you agree to the
                    following terms:
                  </p>
                  <ul className="list-disc pl-5 space-y-2 [&_strong]:text-slate-900">
                    <li>
                      <strong>Authorized Clinical Use:</strong> HealthSync is
                      licensed exclusively to the subscribed clinic and its
                      authorized doctors, receptionists, and pharmacists.
                    </li>
                    <li>
                      <strong>Data Ownership &amp; Responsibility:</strong> The
                      clinic retains full ownership of all patient, billing, and
                      pharmacy records and is responsible for safeguarding staff
                      PINs and WhatsApp Business API credentials.
                    </li>
                    <li>
                      <strong>Hardware &amp; Printer Bundle:</strong> Pre-configured
                      laptops and printers supplied by HealthSync are covered under
                      manufacturer warranty plus onboarding configuration support.
                    </li>
                    <li>
                      <strong>Updates &amp; Support:</strong> Cloud updates and
                      technical support are provided through our official support
                      desk.
                    </li>
                  </ul>
                </>
              )}

              <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                <span>Customer Support: +91 9400033158</span>
                <a
                  href="tel:+919400033158"
                  className="inline-flex items-center gap-1.5 text-slate-900 font-semibold hover:underline"
                >
                  <Phone className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Call 9400033158</span>
                </a>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
