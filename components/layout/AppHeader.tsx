'use client';

import React, { useState, useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { PanelLeft, Search, LogIn, Lock, ChevronDown, Check } from 'lucide-react';
import { NavSection, Patient, InventoryItem } from '@/types';
import { DbClinicLocation } from '@/types/database';
import { GlobalPatientSearch } from '@/components/common/GlobalPatientSearch';
import { GlobalAnalyticsSearch } from '@/components/common/GlobalAnalyticsSearch';
import { useClinic } from '@/context/ClinicContext';

interface AppHeaderProps {
  isMobile: boolean;
  activeSection: NavSection;
  activeSectionLabel: string;
  searchQuery: string;
  setSearchQuery: (v: string) => void;
  isLoggedIn: boolean;
  doctorProfile: { name: string; title: string };
  onToggleSidebar: () => void;
  onBackToGateway: () => void;
  onOpenPinModal: () => void;
  onLogout: () => void;
  requireDoctorPin?: boolean;
  queue?: Patient[];
  onSelectConsult?: (patient: Patient) => void;
  inventory?: InventoryItem[];
  branchName?: string;
  branchCode?: string;
  clinicLocations?: DbClinicLocation[];
  currentLocation?: DbClinicLocation | null;
  onSelectLocation?: (loc: DbClinicLocation) => void;
  isAdmin?: boolean;
}

export function AppHeader({
  isMobile,
  activeSection,
  activeSectionLabel,
  searchQuery,
  setSearchQuery,
  isLoggedIn,
  doctorProfile,
  onToggleSidebar,
  onBackToGateway,
  onOpenPinModal,
  onLogout,
  requireDoctorPin = true,
  queue = [],
  onSelectConsult,
  inventory = [],
  branchName,
  branchCode,
  clinicLocations = [],
  currentLocation,
  onSelectLocation,
  isAdmin = false,
}: AppHeaderProps) {
  const { config } = useClinic();
  const [isSearchExpanded, setIsSearchExpanded] = useState(false);
  const [isBranchMenuOpen, setIsBranchMenuOpen] = useState(false);
  const branchMenuRef = useRef<HTMLDivElement>(null);

  const normalizeLogo = (val?: string | null) => {
    const v = (val || '').trim();
    if (!v || v === '/assets/logo.png') return '';
    if (v.startsWith('http://') || v.startsWith('https://') || v.startsWith('/') || v.startsWith('data:image/')) {
      return v;
    }
    return '';
  };

  const clinicNameForMatch = currentLocation?.clinic_name || '';
  const isConfigSyncedToClinic =
    !clinicNameForMatch ||
    !config.clinic_name ||
    config.clinic_name === 'HealthSync Clinic' ||
    config.clinic_name.trim().toLowerCase() === clinicNameForMatch.trim().toLowerCase();

  const mobileLogoUrl =
    (isConfigSyncedToClinic ? normalizeLogo(config.branch_logo_url) : '') ||
    (isConfigSyncedToClinic ? normalizeLogo(config.logo_url) : '') ||
    normalizeLogo(currentLocation?.logo_url) ||
    '/images/healthsync-logo.png';

  const mobileClinicTitle =
    (clinicNameForMatch && clinicNameForMatch.trim()) ||
    (config.clinic_name && config.clinic_name !== 'HealthSync Clinic' ? config.clinic_name.trim() : '') ||
    'HealthSync';
  const isAnalytics = activeSection === 'analytics';
  const hideSearch =
    activeSection === 'settings' ||
    activeSection === 'admin_doctors' ||
    activeSection === 'inventory';

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (branchMenuRef.current && !branchMenuRef.current.contains(e.target as Node)) {
        setIsBranchMenuOpen(false);
      }
    };
    if (isBranchMenuOpen) {
      document.addEventListener('mousedown', handleOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleOutside);
    };
  }, [isBranchMenuOpen]);

  const isNonDoctorRole =
    isAdmin ||
    /admin/i.test(doctorProfile?.title || '') ||
    /admin/i.test(doctorProfile?.name || '') ||
    /assistant|reception/i.test(doctorProfile?.name || '');
  const cleanDocName = (doctorProfile?.name || '')
    .replace(/^(?:dr\.?|doctor)\s+/gi, '')
    .replace(/^(?:dr\.?|doctor)\s+/gi, '')
    .trim();
  const displayDocName = isNonDoctorRole
    ? cleanDocName || (isAdmin ? 'Clinic Admin' : 'Clinic Assistant')
    : cleanDocName
    ? `Dr. ${cleanDocName}`
    : 'Doctor';

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        document.activeElement?.tagName === 'INPUT' ||
        document.activeElement?.tagName === 'TEXTAREA'
      ) {
        return;
      }
      if (e.key === '/' || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k')) {
        if (!hideSearch) {
          e.preventDefault();
          setIsSearchExpanded(true);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [hideSearch]);

  return (
    <motion.header
      initial={{ opacity: 0, y: -16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: 'easeOut' }}
      className={`w-full bg-[#F8F9FB] flex items-center justify-between no-print relative z-40 ${isMobile ? 'px-4 py-3.5 border-b border-[#ECEEF2]' : 'px-5 lg:px-8 py-5'
        }`}
    >
      {isSearchExpanded && !hideSearch ? (
        <div className="w-full flex items-center">
          {isAnalytics ? (
            <GlobalAnalyticsSearch
              isExpanded={true}
              onClose={() => setIsSearchExpanded(false)}
              placeholder="Search analytics & insights..."
              onSelectItem={(_id, title) => {
                setIsSearchExpanded(false);
                setSearchQuery(title);
              }}
            />
          ) : (
            <GlobalPatientSearch
              isExpanded={true}
              onClose={() => setIsSearchExpanded(false)}
              queue={queue}
              onSelectConsult={(patient) => {
                setIsSearchExpanded(false);
                onSelectConsult?.(patient);
              }}
              placeholder="Search patient by name, phone, age, gender (e.g. Menon, 90000, Female, 20-50)..."
            />
          )}
        </div>
      ) : (
        <>
          <div className="flex items-center space-x-3 flex-shrink-0 min-w-0">
            {!isMobile && (
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.94 }}
                onClick={onToggleSidebar}
                className="w-10 h-10 rounded-xl bg-white border border-[#ECEEF2] shadow-xs flex items-center justify-center text-gray-600 hover:text-[#2563EB] hover:border-blue-200 hover:bg-blue-50/40 transition cursor-pointer flex-shrink-0"
                title="Toggle sidebar (Ctrl+B)"
                aria-label="Toggle navigation"
              >
                <PanelLeft className="w-4 h-4 stroke-[2]" />
              </motion.button>
            )}

            {isMobile ? (
              <div className="flex items-center space-x-2.5 min-w-0 flex-1 pr-1">
                <div className="w-9 h-9 rounded-xl bg-white border border-blue-100 p-1 flex items-center justify-center flex-shrink-0 overflow-hidden shadow-2xs">
                  <img
                    key={mobileLogoUrl}
                    src={mobileLogoUrl}
                    alt={`${mobileClinicTitle} Logo`}
                    onError={(e) => {
                      const img = e.currentTarget;
                      if (!img.src.endsWith('/images/healthsync-logo.png')) {
                        img.src = '/images/healthsync-logo.png';
                      }
                    }}
                    className="w-full h-full object-contain"
                  />
                </div>
                <div className="flex flex-col min-w-0 flex-1">
                  <span className="text-sm font-bold text-[#16191E] truncate leading-tight">
                    {activeSectionLabel}
                  </span>
                  <span className="text-[10px] font-semibold text-[#8A909D] truncate leading-tight">
                    {mobileClinicTitle}
                    {isAdmin && branchName ? ` · ${branchName}` : ''}
                  </span>
                </div>
                {isAdmin && branchName && clinicLocations.length > 0 && (
                  <div className="relative flex-shrink-0" ref={branchMenuRef}>
                    <button
                      type="button"
                      onClick={() => setIsBranchMenuOpen((prev) => !prev)}
                      className="w-7 h-7 rounded-lg bg-blue-50/90 border border-blue-200/80 text-[#2563EB] flex items-center justify-center cursor-pointer"
                      title={`Switch branch (Active: ${branchName})`}
                    >
                      <ChevronDown
                        className={`w-3.5 h-3.5 transition-transform duration-200 ${
                          isBranchMenuOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    {isBranchMenuOpen && (
                      <div className="absolute left-0 mt-2 w-64 bg-white rounded-2xl shadow-xl border border-slate-200 py-2 z-50">
                        <div className="px-3 py-1.5 border-b border-slate-100 flex items-center justify-between">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            Clinic Branches
                          </span>
                          <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-blue-50 text-blue-600 border border-blue-100">
                            Admin Access
                          </span>
                        </div>
                        <div className="max-h-60 overflow-y-auto py-1 divide-y divide-slate-50">
                          {clinicLocations.map((loc) => {
                            const isCurrent =
                              currentLocation?.id === loc.id || loc.branch_name === branchName;
                            return (
                              <button
                                key={loc.id}
                                type="button"
                                onClick={() => {
                                  onSelectLocation?.(loc);
                                  setIsBranchMenuOpen(false);
                                }}
                                className={`w-full text-left px-3.5 py-2.5 flex items-center justify-between text-xs transition cursor-pointer ${
                                  isCurrent
                                    ? 'bg-blue-50/80 text-blue-700 font-bold'
                                    : 'text-slate-700 hover:bg-slate-50 font-medium'
                                }`}
                              >
                                <span className="truncate pr-2 font-semibold text-slate-800">
                                  {loc.branch_name}
                                </span>
                                {isCurrent && (
                                  <Check className="w-4 h-4 text-blue-600 stroke-[2.5] flex-shrink-0" />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="relative flex items-center space-x-2.5 flex-shrink-0">
                <span className="text-xs font-bold uppercase tracking-wider text-[#8A909D] whitespace-nowrap">
                  CLMS Worklist
                </span>
                {isAdmin && branchName && (
                  <div className="relative" ref={branchMenuRef}>
                    <button
                      type="button"
                      onClick={() => {
                        if (clinicLocations.length > 0) {
                          setIsBranchMenuOpen((prev) => !prev);
                        }
                      }}
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-blue-50/90 text-[#2563EB] border border-blue-200/80 shadow-2xs select-none transition ${
                        clinicLocations.length > 0
                          ? 'hover:bg-blue-100/90 hover:border-blue-300 cursor-pointer'
                          : 'cursor-default'
                      }`}
                      title={`Switch branch (Active: ${branchName})`}
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-[#2563EB] animate-pulse flex-shrink-0" />
                      <span className="truncate max-w-[180px] sm:max-w-[260px]">
                        {branchName} {branchCode ? `(${branchCode})` : ''}
                      </span>
                      {clinicLocations.length > 0 && (
                        <ChevronDown
                          className={`w-3 h-3 text-[#2563EB] transition-transform duration-200 flex-shrink-0 ${
                            isBranchMenuOpen ? 'rotate-180' : ''
                          }`}
                        />
                      )}
                    </button>

                    {isAdmin && isBranchMenuOpen && (
                      <div className="absolute left-0 mt-2 w-64 sm:w-72 bg-white rounded-2xl shadow-xl border border-slate-200 py-2 z-50 animate-in fade-in zoom-in-95 duration-150">
                        <div className="px-3 py-1.5 border-b border-slate-100 flex items-center justify-between">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            Clinic Branches
                          </span>
                          <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-blue-50 text-blue-600 border border-blue-100">
                            Admin Access
                          </span>
                        </div>

                        <div className="max-h-60 overflow-y-auto py-1 divide-y divide-slate-50">
                          {clinicLocations.map((loc) => {
                            const isCurrent =
                              currentLocation?.id === loc.id || loc.branch_name === branchName;
                            return (
                              <button
                                key={loc.id}
                                type="button"
                                onClick={() => {
                                  onSelectLocation?.(loc);
                                  setIsBranchMenuOpen(false);
                                }}
                                className={`w-full text-left px-3.5 py-2.5 flex items-center justify-between text-xs transition cursor-pointer ${
                                  isCurrent
                                    ? 'bg-blue-50/80 text-blue-700 font-bold'
                                    : 'text-slate-700 hover:bg-slate-50 font-medium'
                                }`}
                              >
                                <div className="flex flex-col min-w-0 pr-2">
                                  <span className="truncate font-semibold text-slate-800">
                                    {loc.branch_name}
                                  </span>
                                  <span className="text-[10px] text-slate-400 truncate">
                                    {loc.branch_code
                                      ? `Code: ${loc.branch_code}`
                                      : loc.address_line1 || loc.address || 'Branch location'}
                                  </span>
                                </div>
                                {isCurrent && (
                                  <Check className="w-4 h-4 text-blue-600 stroke-[2.5] flex-shrink-0" />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className={`flex items-center min-w-0 ${isMobile ? 'space-x-1.5' : 'space-x-2.5 sm:space-x-3'}`}>
            {isMobile && !hideSearch && (
              <button
                type="button"
                onClick={() => setIsSearchExpanded(true)}
                className="w-9 h-9 rounded-xl bg-white border border-[#ECEEF2] flex items-center justify-center text-[#2563EB] shadow-2xs hover:bg-blue-50 transition cursor-pointer flex-shrink-0"
                title={isAnalytics ? 'Search analytics' : 'Search patients'}
              >
                <Search className="w-4 h-4 stroke-[2.2]" />
              </button>
            )}

            {!isMobile && !hideSearch && (
              <motion.div
                initial={{ opacity: 0, scale: 0.92 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.25 }}
                className="flex-shrink-0"
              >
                <div
                  onClick={() => setIsSearchExpanded(true)}
                  className="relative flex items-center cursor-pointer w-44 sm:w-56 md:w-64 lg:w-72 xl:w-80 h-10 pl-10 pr-3.5 bg-[#ECEEF2] hover:bg-[#E6E8ED] border border-transparent rounded-xl text-xs text-gray-500 transition-all duration-200 group"
                  title={
                    isAnalytics
                      ? 'Search analytics'
                      : 'Search patients (press / or click)'
                  }
                >
                  <span className="absolute inset-y-0 left-0 flex items-center pl-3.5 pointer-events-none text-[#2563EB] group-hover:scale-105 transition-transform">
                    <Search className="w-4 h-4 stroke-[2]" />
                  </span>
                  <span className="truncate text-gray-500 group-hover:text-gray-700">
                    {isAnalytics
                      ? 'Search analytics & insights...'
                      : 'Search patient, phone, age...'}
                  </span>
                </div>
              </motion.div>
            )}

            {isLoggedIn || !requireDoctorPin ? (
              <div className="flex items-center space-x-1.5 sm:space-x-2 flex-shrink-0">
                <span
                  className={`font-bold bg-[#EBECEF] text-[#16191E] rounded-xl border border-[#ECEEF2] flex items-center whitespace-nowrap ${isMobile ? 'h-9 text-[10px] px-2 max-w-[105px] truncate' : 'h-10 text-xs px-3 sm:px-3.5'
                    }`}
                >
                  <span className="hidden xl:inline">
                    {displayDocName} ({doctorProfile.title})
                  </span>
                  <span className="xl:hidden truncate">{displayDocName}</span>
                </span>
                {requireDoctorPin && (
                  <motion.button
                    whileHover={{ scale: 1.04 }}
                    whileTap={{ scale: 0.96 }}
                    onClick={onLogout}
                    className={`bg-[#2563EB] hover:bg-blue-700 text-white font-semibold rounded-xl flex items-center justify-center transition duration-150 cursor-pointer whitespace-nowrap flex-shrink-0 group shadow-2xs ${
                      isMobile ? 'h-9 text-[11px] px-2.5 min-w-[74px] space-x-1' : 'h-10 text-xs px-3.5 min-w-[82px] space-x-1.5'
                    }`}
                    title="Lock Doctor Session"
                  >
                    <Lock className="w-3.5 h-3.5 text-blue-200 group-hover:text-white stroke-[2.2] flex-shrink-0" />
                    <span>Exit</span>
                  </motion.button>
                )}
              </div>
            ) : (
              <div className="flex items-center space-x-1.5 sm:space-x-2 flex-shrink-0">
                <span
                  className={`font-semibold bg-[#EBECEF] text-[#16191E] rounded-xl border border-[#ECEEF2] flex items-center whitespace-nowrap ${
                    isMobile ? 'h-9 text-[10px] px-2 max-w-[110px] truncate' : 'h-10 text-xs px-3 sm:px-3.5'
                  }`}
                >
                  <span className="hidden xl:inline">
                    {displayDocName} ({doctorProfile.title || 'Reception & Triage'})
                  </span>
                  <span className="xl:hidden truncate">{displayDocName}</span>
                </span>
                <motion.button
                  whileHover={{ scale: 1.04 }}
                  whileTap={{ scale: 0.96 }}
                  onClick={onOpenPinModal}
                  className={`bg-[#2563EB] hover:bg-blue-700 text-white font-semibold rounded-xl flex items-center justify-center transition duration-150 cursor-pointer whitespace-nowrap flex-shrink-0 group shadow-2xs ${
                    isMobile ? 'h-9 text-[11px] px-2.5 min-w-[74px] space-x-1' : 'h-10 text-xs px-3.5 min-w-[96px] space-x-1.5'
                  }`}
                  title="Unlock Doctor or Admin Session"
                >
                  <LogIn className="w-3.5 h-3.5 text-blue-200 group-hover:text-white stroke-[2.2] flex-shrink-0" />
                  <span className="whitespace-nowrap">Doctor PIN</span>
                </motion.button>
              </div>
            )}
          </div>
        </>
      )}
    </motion.header>
  );
}

export default AppHeader;
