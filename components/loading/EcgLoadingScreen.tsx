'use client';

import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useClinic } from '@/context/ClinicContext';
import { PLAN_CONFIG } from '@/lib/planFeatures';

export default function EcgLoadingScreen() {
  const { isLoading, dismissLoading, planTier } = useClinic();
  const planInfo = PLAN_CONFIG[planTier];
  const [dots, setDots] = useState(1);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const dotInterval = setInterval(() => {
      setDots(prev => (prev % 3) + 1);
    }, 450);

    return () => clearInterval(dotInterval);
  }, []);

  return (
    <AnimatePresence>
      {isLoading && (
        <motion.div
          key="ecg-loading-screen"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.55, ease: 'easeInOut' } }}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center"
          style={{
            background: '#ffffff'
          }}
        >
          <div className="absolute inset-0 overflow-hidden pointer-events-none">
            <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-white/20 rounded-full blur-3xl animate-pulse" />
            <div className="absolute bottom-1/4 left-1/2 -translate-x-1/2 translate-y-1/2 w-80 h-80 bg-white/15 rounded-full blur-3xl" />
          </div>

          <div className="relative z-10 flex flex-col items-center text-center px-6 max-w-sm w-full">
            <div className="relative mb-8 w-44 h-44 flex items-center justify-center">
              <div className="absolute inset-0 rounded-full border animate-pulse-ring" style={{ borderColor: 'rgba(37,99,235,0.3)' }} />

              <div className="relative w-40 h-40 rounded-full bg-white backdrop-blur-md border shadow-[0_0_50px_rgba(37,99,235,0.15)] flex items-center justify-center overflow-hidden" style={{ borderColor: 'rgba(37,99,235,0.12)' }}>

                <div className="absolute inset-0 rounded-full border-2 border-transparent animate-spin [animation-duration:8s]" style={{ borderTopColor: 'rgba(37,99,235,0.7)', borderLeftColor: 'rgba(37,99,235,0.4)' }} />

                <svg
                  className="w-32 h-20 text-black animate-ecg-glow"
                  viewBox="0 0 160 80"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                >
                  <path
                    d="M10 40 H45 L55 22 L65 58 L75 10 L88 70 L98 32 L106 44 L114 40 H150"
                    stroke="rgba(37, 99, 235, 0.2)"
                    strokeWidth="4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M10 40 H45 L55 22 L65 58 L75 10 L88 70 L98 32 L106 44 L114 40 H150"
                    stroke="#2563EB"
                    strokeWidth="4.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="animate-ecg-draw"
                  />
                </svg>

              </div>
            </div>

            <div className="mb-3">
              <h1 className="text-4xl font-display font-extrabold tracking-tight flex items-center justify-center" style={{ color: '#2563EB' }}>
                <img
                  src="/images/healthsync-logo.png"
                  alt="HealthSync Logo"
                  className="w-10 h-10 object-contain rounded-xl mr-2.5 flex-shrink-0"
                />
                Health<span className="font-display font-extrabold ml-0.5" style={{ color: '#93b4f5' }}>Sync</span>
              </h1>
              {mounted && (
                <div className="mt-2.5 flex justify-center">
                  <span className="inline-flex items-center px-3 py-0.5 rounded-full text-[10px] font-bold tracking-[0.18em] uppercase bg-blue-50 text-[#2563EB] border border-blue-200/80">
                    {planInfo.label}
                  </span>
                </div>
              )}
            </div>

            <div className="w-full flex items-center justify-center gap-3 mb-10 opacity-90">
              <div className="h-[1px] w-12 bg-gradient-to-r from-transparent" style={{ background: 'linear-gradient(to right, transparent, rgba(37,99,235,0.4))' }} />
              <span className="text-[11px] font-display font-bold tracking-[0.22em] uppercase" style={{ color: 'rgba(37,99,235,0.6)' }}>
                A PRODUCT OF <span className="font-display font-extrabold" style={{ color: '#2563EB' }}>GLIDEBAY</span>
              </span>
              <div className="h-[1px] w-12" style={{ background: 'linear-gradient(to left, transparent, rgba(37,99,235,0.4))' }} />
            </div>

            <div className="flex items-center justify-center gap-2 mb-3">
              <div
                className={`w-2.5 h-2.5 rounded-full transition-all duration-300 ${dots >= 1 ? 'scale-110' : ''}`}
                style={{ background: dots >= 1 ? '#2563EB' : 'rgba(37,99,235,0.2)', boxShadow: dots >= 1 ? '0 0 10px rgba(37,99,235,0.4)' : 'none' }}
              />
              <div
                className={`w-2.5 h-2.5 rounded-full transition-all duration-300 ${dots >= 2 ? 'scale-110' : ''}`}
                style={{ background: dots >= 2 ? '#2563EB' : 'rgba(37,99,235,0.2)', boxShadow: dots >= 2 ? '0 0 10px rgba(37,99,235,0.4)' : 'none' }}
              />
              <div
                className={`w-2.5 h-2.5 rounded-full transition-all duration-300 ${dots >= 3 ? 'scale-110' : ''}`}
                style={{ background: dots >= 3 ? '#2563EB' : 'rgba(37,99,235,0.2)', boxShadow: dots >= 3 ? '0 0 10px rgba(37,99,235,0.4)' : 'none' }}
              />
            </div>

            <p className="text-[11px] font-display font-semibold tracking-[0.25em] uppercase mb-6" style={{ color: 'rgba(37,99,235,0.5)' }}>
              INITIALIZING SYSTEM...
            </p>

            <button
              onClick={dismissLoading}
              className="text-xs font-display px-4 py-1.5 rounded-full backdrop-blur-md transition-all active:scale-95 cursor-pointer"
              style={{ color: 'rgba(37,99,235,0.5)', border: '1px solid rgba(37,99,235,0.15)' }}
              onMouseEnter={e => { (e.target as HTMLButtonElement).style.color = '#2563EB'; (e.target as HTMLButtonElement).style.borderColor = 'rgba(37,99,235,0.4)'; }}
              onMouseLeave={e => { (e.target as HTMLButtonElement).style.color = 'rgba(37,99,235,0.5)'; (e.target as HTMLButtonElement).style.borderColor = 'rgba(37,99,235,0.15)'; }}
            >
              Skip Intro →
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
