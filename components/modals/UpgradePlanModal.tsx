'use client';

import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Lock, Phone, Check } from 'lucide-react';
import { PlanTier, PLAN_CONFIG } from '@/lib/planFeatures';

interface UpgradePlanModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentTier: PlanTier;
  requiredTier?: PlanTier;
  featureName?: string;
  reason?: string;
}

export function UpgradePlanModal({
  isOpen,
  onClose,
  currentTier,
  requiredTier = 'pro',
  featureName = 'This feature',
  reason,
}: UpgradePlanModalProps) {
  const targetPlan = PLAN_CONFIG[requiredTier];
  const currentPlan = PLAN_CONFIG[currentTier];

  const highlights =
    requiredTier === 'advanced'
      ? [
          'Full Pharmacy Stock, FEFO Batches & Low-Stock Shortbook',
          'EcoGreen-style Purchase Orders (PO), GRN & Expiry Returns',
          'Up to 2 Clinic Branches, 5 Doctors & 3 Concurrent Devices per PIN',
          '1-Year Visit Logs & Prescription History',
        ]
      : [
          'Full 4-Tab Analytics & Revenue Reports',
          'WhatsApp Turn Alerts, Auto-Reminders & Reschedule Alerts',
          'Custom Prescription Print Calibrator & WhatsApp Templates',
          'Unlimited Branches, Unlimited Doctors & Unlimited Devices per PIN',
          'Pro Active Devices Session Manager with Force-Logout',
        ];

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ duration: 0.18 }}
            className="w-full max-w-md bg-white rounded-2xl border border-[#ECEEF2] shadow-2xl overflow-hidden"
          >
            <div className="p-5 sm:p-6 border-b border-[#ECEEF2] flex items-start justify-between gap-3 bg-white">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#F8F9FB] border border-[#ECEEF2] text-[#16191E] flex items-center justify-center flex-shrink-0">
                  <Lock className="w-4 h-4 stroke-[2]" />
                </div>
                <div>
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-slate-600 bg-slate-100 border border-[#ECEEF2] px-2 py-0.5 rounded-full">
                    Current Plan: {currentPlan.label}
                  </span>
                  <h3 className="text-base font-semibold text-[#16191E] mt-1">
                    Upgrade to {targetPlan.label}
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                aria-label="Close upgrade modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 sm:p-6 space-y-4">
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                {reason ||
                  `${featureName} is included in the HealthSync ${targetPlan.label} plan (${targetPlan.tagline}).`}
              </p>

              <div className="rounded-xl border border-[#ECEEF2] bg-[#F8F9FB] p-4 space-y-2.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Included in {targetPlan.label}
                </p>
                <ul className="space-y-2">
                  {highlights.map((item) => (
                    <li key={item} className="flex items-start gap-2.5 text-xs text-slate-700">
                      <Check className="w-3.5 h-3.5 text-[#2563EB] flex-shrink-0 mt-0.5 stroke-[2.2]" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#ECEEF2]">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl border border-[#ECEEF2] text-xs font-semibold text-slate-600 hover:bg-slate-50 transition cursor-pointer"
                >
                  Close
                </button>
                <a
                  href="tel:+919400033158"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-semibold shadow-2xs transition"
                >
                  <Phone className="w-3.5 h-3.5" />
                  <span>Upgrade: Call 9400033158</span>
                </a>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
