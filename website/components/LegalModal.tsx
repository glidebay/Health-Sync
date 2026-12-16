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
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
        >
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.97 }}
            className="w-full max-w-2xl max-h-[85vh] rounded-3xl border border-white/15 bg-[#0D1322] text-slate-200 shadow-2xl flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onChangeTab("privacy")}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer ${
                    activeTab === "privacy"
                      ? "bg-blue-600 text-white"
                      : "bg-white/5 text-slate-400 hover:text-white"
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
                      ? "bg-blue-600 text-white"
                      : "bg-white/5 text-slate-400 hover:text-white"
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Terms &amp; Conditions</span>
                </button>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Content */}
            <div className="p-6 overflow-y-auto space-y-4 text-xs sm:text-sm text-slate-300 leading-relaxed">
              {activeTab === "privacy" ? (
                <>
                  <h3 className="text-lg font-bold text-white">
                    HealthSync Privacy Policy
                  </h3>
                  <p>
                    HealthSync is designed for medical clinics and pharmacies with
                    strict tenant and branch isolation. Your clinic owns 100% of
                    its patient, prescription, appointment, and inventory records.
                  </p>
                  <ul className="list-disc pl-5 space-y-2">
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
                  <h3 className="text-lg font-bold text-white">
                    HealthSync Terms &amp; Conditions
                  </h3>
                  <p>
                    By installing the HealthSync Windows Desktop Application or
                    accessing the HealthSync web portal, you agree to the
                    following terms:
                  </p>
                  <ul className="list-disc pl-5 space-y-2">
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

              <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                <span>Customer Support: +91 9400033158</span>
                <a
                  href="tel:+919400033158"
                  className="inline-flex items-center gap-1.5 text-emerald-400 font-semibold hover:underline"
                >
                  <Phone className="w-3.5 h-3.5" />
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
