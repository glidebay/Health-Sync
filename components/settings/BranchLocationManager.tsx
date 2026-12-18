'use client';

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  MapPin,
  Building2,
  Phone,
  KeyRound,
  Plus,
  ExternalLink,
  Check,
  Copy,
  Edit3,
  RefreshCw,
  MessageSquare,
  Users,
  X,
  Upload,
  Trash2,
} from 'lucide-react';
import { DbClinicLocation } from '@/types/database';
import { fetchClinicLocations } from '@/lib/supabaseService';
import { supabase } from '@/lib/supabaseClient';
import EcgActionLoader from '@/components/loading/EcgActionLoader';
import { useClinic } from '@/context/ClinicContext';
import { PLAN_CONFIG } from '@/lib/planFeatures';
import { UpgradePlanModal } from '@/components/modals/UpgradePlanModal';

interface BranchLocationManagerProps {
  currentLocationId?: string;
  onSelectLocation?: (loc: DbClinicLocation) => void;
  clinicId?: string | null;
  clinicName?: string | null;
  onRefreshLocations?: () => Promise<void>;
}

export function BranchLocationManager({
  currentLocationId,
  onSelectLocation,
  clinicId,
  clinicName,
  onRefreshLocations,
}: BranchLocationManagerProps = {}) {
  const [locations, setLocations] = useState<DbClinicLocation[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Modal / Edit state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [editingLoc, setEditingLoc] = useState<DbClinicLocation | null>(null);

  // Form inputs (styled to match Walkin Register UI)
  const [formName, setFormName] = useState('');
  const [formCode, setFormCode] = useState('');
  const [formPin, setFormPin] = useState('1234');
  const [formAddress, setFormAddress] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formQuota, setFormQuota] = useState('40');
  const [formLogoUrl, setFormLogoUrl] = useState('');
  const logoInputRef = React.useRef<HTMLInputElement | null>(null);

  const loadLocations = async () => {
    setIsLoading(true);
    const startTime = Date.now();
    try {
      const activeClinic =
        clinicId ||
        (typeof window !== 'undefined' ? localStorage.getItem('healthsync_active_clinic_id') : null) ||
        undefined;
      let locs = await fetchClinicLocations(activeClinic);

      if (clinicId) {
        locs = locs.filter((l) => l.clinic_id === clinicId);
      }
      setLocations(locs);
      const elapsed = Date.now() - startTime;
      if (elapsed < 450) {
        await new Promise((r) => setTimeout(r, 450 - elapsed));
      }
    } catch (e) {
      console.warn('Failed loading branches:', e);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadLocations();
  }, [clinicId]);

  const { planTier } = useClinic();
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);

  const handleOpenAdd = () => {
    const maxBranches = PLAN_CONFIG[planTier].maxBranches;
    if (locations.length >= maxBranches) {
      setShowUpgradeModal(true);
      return;
    }
    setEditingLoc(null);
    setFormName('');
    setFormCode(`HS-LOC-${Math.floor(100 + Math.random() * 900)}`);
    setFormPin('1234');
    setFormAddress('');
    setFormPhone('');
    setFormQuota('40');
    setFormLogoUrl('');
    setIsModalOpen(true);
  };

  const handleOpenEdit = (loc: DbClinicLocation) => {
    setEditingLoc(loc);
    setFormName(loc.branch_name || '');
    setFormCode(loc.branch_code || '');
    setFormPin(loc.gateway_pin || '1234');
    setFormAddress(loc.address || '');
    setFormPhone(loc.phone || '');
    setFormQuota(String(loc.daily_quota || 40));
    setFormLogoUrl(loc.logo_url || '');
    setIsModalOpen(true);
  };

  const handleLogoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setFormLogoUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const getFullBookingUrl = (loc: DbClinicLocation): string => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://healthsync.in';
    const path =
      loc.booking_url ||
      (loc.branch_slug ? `/${loc.branch_slug}/booking` : `/booking?branch=${loc.branch_code || loc.id}`);
    return `${origin}${path.startsWith('/') ? '' : '/'}${path}`;
  };

  const handleCopyUrl = (loc: DbClinicLocation) => {
    const fullUrl = getFullBookingUrl(loc);
    navigator.clipboard.writeText(fullUrl);
    setCopiedCode(loc.id);
    setTimeout(() => setCopiedCode(null), 2500);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim() || !formCode.trim()) return;

    setIsSaving(true);
    try {
      const payload: Record<string, any> = {
        branch_name: formName.trim(),
        branch_code: formCode.trim().toUpperCase(),
        gateway_pin: formPin.trim() || '1234',
        address: formAddress.trim() || null,
        phone: formPhone.trim() || null,
        daily_quota: parseInt(formQuota, 10) || 40,
        logo_url: formLogoUrl.trim() || null,
        updated_at: new Date().toISOString(),
      };

      if (editingLoc) {
        await supabase
          .from('clinic_locations')
          .update(payload)
          .eq('id', editingLoc.id);

        if (editingLoc.id === currentLocationId && onSelectLocation) {
          onSelectLocation({
            ...editingLoc,
            ...payload,
          });
        }
      } else {
        const activeClinic =
          clinicId ||
          (typeof window !== 'undefined' ? localStorage.getItem('healthsync_active_clinic_id') : null) ||
          'c714c4c3-e1ba-4f9c-bac9-ed20763d6f5c';
        const activeName = clinicName || 'HealthSync Clinic';
        const newId = `loc-${formCode.trim().toLowerCase().replace(/[^a-z0-9]/g, '-')}`;
        payload.id = newId;
        payload.clinic_id = activeClinic;
        payload.clinic_name = activeName;
        payload.is_active = true;
        await supabase.from('clinic_locations').insert([payload]);
      }

      await loadLocations();
      await onRefreshLocations?.();
      setIsModalOpen(false);
    } catch (err) {
      console.error('Failed to save branch location:', err);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <EcgActionLoader isLoading={isLoading || isSaving} fullscreen={true} />

      {/* Editorial Header */}
      <div className="bg-white rounded-2xl border border-[#ECEEF2] p-6 sm:p-8 shadow-2xs flex flex-col sm:flex-row sm:items-end justify-between gap-5">
        <div>
          <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400 block">
            Branch Directory • {locations.length} {locations.length === 1 ? 'Location' : 'Locations'}
          </span>
          <h2 className="mt-1.5 text-base sm:text-lg font-semibold text-[#16191E]">
            Branches &amp; Clinic Locations
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Manage physical branches, dedicated WhatsApp lines, and assistant gateway credentials.
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenAdd}
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#2563EB] hover:bg-blue-700 text-white font-medium rounded-full text-xs shadow-2xs transition cursor-pointer self-start sm:self-auto whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add New Branch</span>
        </button>
      </div>

      {/* Sub-divided Branch Cards Grid */}
      {locations.length === 0 && !isLoading ? (
        <div className="bg-white rounded-2xl p-12 text-center border border-[#ECEEF2] shadow-2xs">
          <div className="w-11 h-11 rounded-full border border-slate-200 bg-slate-50 text-slate-400 flex items-center justify-center mx-auto mb-3.5">
            <MapPin className="w-5 h-5 stroke-[1.75]" />
          </div>
          <h4 className="text-sm font-medium text-slate-800">No Branch Locations Found</h4>
          <p className="text-xs text-slate-400 mt-1.5 max-w-sm mx-auto">
            Click &quot;Add New Branch&quot; above to configure your first clinic location and gateway credentials.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
          {locations.map((loc, index) => {
            const code = loc.branch_code || loc.id;
            const isCopied = copiedCode === loc.id;
            const fullBookingUrl = getFullBookingUrl(loc);
            const isActive = currentLocationId === loc.id;
            const cardNumber = String(index + 1).padStart(2, '0');
            const initials = (loc.branch_name || 'BR')
              .split(/[\s-]+/)
              .map((w) => w[0])
              .filter(Boolean)
              .slice(0, 2)
              .join('')
              .toUpperCase();

            return (
              <div
                key={loc.id}
                className={`bg-white rounded-2xl border p-5 sm:p-6 shadow-2xs flex flex-col justify-between gap-4 hover:border-slate-300 transition duration-150 ${
                  isActive ? 'border-blue-500 ring-1 ring-blue-500/15' : 'border-[#ECEEF2]'
                }`}
              >
                <div className="space-y-4">
                  {/* Top: Avatar/Logo, Branch Name, Badges, Index */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-full border border-blue-100 bg-blue-50 flex items-center justify-center text-[#2563EB] font-medium text-xs flex-shrink-0 overflow-hidden">
                        {loc.logo_url ? (
                          <img
                            src={loc.logo_url}
                            alt={loc.branch_name}
                            className="w-full h-full object-contain p-1 bg-white"
                          />
                        ) : (
                          initials || 'BR'
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="text-sm sm:text-base font-semibold text-[#16191E] truncate">
                            {loc.branch_name}
                          </h4>
                          {isActive && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200/70">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                              Active
                            </span>
                          )}
                          {loc.whatsapp_phone_number_id && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-medium bg-blue-50 text-[#2563EB] border border-blue-200/70">
                              WA Routed
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5 truncate">
                          {loc.address || 'Physical address not configured'}
                        </p>
                      </div>
                    </div>
                    <span className="text-xs font-medium text-slate-400 tabular-nums pt-0.5">
                      {cardNumber}
                    </span>
                  </div>

                  {/* Operational Credentials Box */}
                  <div className="grid grid-cols-3 gap-3 text-xs p-3.5 bg-slate-50/70 rounded-xl border border-[#ECEEF2] text-slate-600">
                    <div>
                      <span className="text-[11px] text-slate-400 block mb-0.5">Branch Code</span>
                      <span className="font-medium text-slate-800 truncate block">{code || '—'}</span>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-400 block mb-0.5">Daily Quota</span>
                      <span className="font-medium text-slate-800">{loc.daily_quota || 40} pts</span>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-400 block mb-0.5">Gateway PIN</span>
                      <span className="font-medium text-blue-700 tabular-nums">{loc.gateway_pin || '1234'}</span>
                    </div>
                  </div>

                  {/* WhatsApp Contact Scope */}
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-[11px] text-slate-400 font-medium">
                      WhatsApp Contact
                    </span>
                    {loc.whatsapp_display_number || loc.phone ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-medium bg-blue-50 text-blue-700 border border-blue-200/70">
                        <Phone className="w-3 h-3 text-blue-500" />
                        <span>{loc.whatsapp_display_number || loc.phone}</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-medium border border-slate-200 bg-white text-slate-500">
                        <Phone className="w-3 h-3 text-slate-400" />
                        <span>Not configured</span>
                      </span>
                    )}
                  </div>
                </div>

                {/* Bottom Actions */}
                <div className="pt-3.5 border-t border-slate-100 flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopyUrl(loc)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 transition-colors cursor-pointer"
                      title="Copy online booking link for this branch"
                    >
                      {isCopied ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-600" />
                          <span className="text-emerald-600">Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3 text-slate-400" />
                          <span>Copy Booking Link</span>
                        </>
                      )}
                    </button>

                    <a
                      href={fullBookingUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center w-8 h-8 rounded-full text-slate-600 bg-white hover:bg-slate-100 border border-slate-200 transition-colors cursor-pointer"
                      title="Open booking portal in new tab"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleOpenEdit(loc)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium text-slate-700 bg-white hover:bg-[#2563EB] hover:text-white hover:border-[#2563EB] border border-slate-200 transition-colors cursor-pointer"
                    title="Edit branch details"
                  >
                    <Edit3 className="w-3 h-3" />
                    <span>Edit</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* POPUP MODAL: ADD / EDIT BRANCH */}
      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh] relative"
            >
              {/* Modal Header */}
              <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                <h3 className="text-sm font-bold text-slate-800">
                  {editingLoc ? 'Edit Branch Location' : 'Add New Branch'}
                </h3>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="p-1 rounded-lg hover:bg-slate-200 text-slate-400 hover:text-slate-700 transition cursor-pointer"
                  aria-label="Close"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Modal Body */}
              <form onSubmit={handleSave} className="p-6 overflow-y-auto space-y-4">
                {/* Branch Logo Upload */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Branch Logo <span className="text-slate-400 font-normal">(Optional)</span>
                  </label>
                  <input
                    ref={logoInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleLogoFileChange}
                    className="hidden"
                  />
                  {formLogoUrl ? (
                    <div className="flex items-center gap-3 p-2.5 bg-slate-50 border border-slate-200 rounded-xl">
                      <div className="w-11 h-11 rounded-lg border border-slate-200 bg-white overflow-hidden flex items-center justify-center p-1 flex-shrink-0">
                        <img src={formLogoUrl} alt="Branch logo" className="w-full h-full object-contain" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <span className="text-xs font-bold text-slate-800 block truncate">Branch Logo Ready</span>
                        <span className="text-[11px] text-slate-400">Saved for this branch</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => logoInputRef.current?.click()}
                          className="px-2.5 py-1 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg text-[11px] font-semibold text-slate-700 cursor-pointer"
                        >
                          Change
                        </button>
                        <button
                          type="button"
                          onClick={() => setFormLogoUrl('')}
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                          title="Remove branch logo"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => logoInputRef.current?.click()}
                      className="w-full border border-dashed border-slate-300 hover:border-blue-500 rounded-xl p-3 flex items-center justify-center gap-2 text-xs font-semibold text-slate-600 hover:text-blue-600 bg-slate-50/50 hover:bg-blue-50/30 transition cursor-pointer"
                    >
                      <Upload className="w-4 h-4" />
                      <span>Upload Branch Logo (PNG, JPG, SVG)</span>
                    </button>
                  )}
                </div>

                {/* Branch Name */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Branch Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Apollo Clinic - Ernakulam"
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    className="w-full px-3.5 py-2 text-xs border border-slate-200 rounded-xl focus:border-blue-500 focus:outline-hidden"
                  />
                </div>

                {/* Branch Code & Assistant Gateway PIN */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Branch Code <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. APL-EKM"
                      value={formCode}
                      onChange={(e) => setFormCode(e.target.value.toUpperCase())}
                      className="w-full px-3.5 py-2 text-xs font-mono font-bold border border-slate-200 rounded-xl focus:border-blue-500 focus:outline-hidden"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Gateway PIN <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={6}
                      placeholder="1234"
                      value={formPin}
                      onChange={(e) => setFormPin(e.target.value)}
                      className="w-full px-3.5 py-2 text-xs font-mono font-bold border border-slate-200 rounded-xl focus:border-blue-500 focus:outline-hidden"
                    />
                  </div>
                </div>

                {/* Physical Address */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Physical Address
                  </label>
                  <input
                    type="text"
                    placeholder="Physical street address & landmark"
                    value={formAddress}
                    onChange={(e) => setFormAddress(e.target.value)}
                    className="w-full px-3.5 py-2 text-xs border border-slate-200 rounded-xl focus:border-blue-500 focus:outline-hidden"
                  />
                </div>

                {/* WhatsApp Contact & Daily Quota */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      WhatsApp Contact
                    </label>
                    <input
                      type="tel"
                      placeholder="+91 98460 12345"
                      value={formPhone}
                      onChange={(e) => setFormPhone(e.target.value)}
                      className="w-full px-3.5 py-2 text-xs border border-slate-200 rounded-xl focus:border-blue-500 focus:outline-hidden"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Daily Quota
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="500"
                      placeholder="40"
                      value={formQuota}
                      onChange={(e) => setFormQuota(e.target.value)}
                      className="w-full px-3.5 py-2 text-xs border border-slate-200 rounded-xl focus:border-blue-500 focus:outline-hidden"
                    />
                  </div>
                </div>

              {/* Modal Footer */}
              <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-full border border-slate-200 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2 text-xs font-medium bg-[#2563EB] hover:bg-blue-700 text-white rounded-full shadow-2xs transition cursor-pointer disabled:opacity-50"
                >
                  {isSaving ? 'Saving...' : editingLoc ? 'Save Changes' : 'Create Branch'}
                </button>
              </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <UpgradePlanModal
        isOpen={showUpgradeModal}
        onClose={() => setShowUpgradeModal(false)}
        currentTier={planTier}
        requiredTier={planTier === 'basic' ? 'advanced' : 'pro'}
        featureName="Additional Clinic Branches"
        reason={`Your ${PLAN_CONFIG[planTier].label} plan allows up to ${PLAN_CONFIG[planTier].maxBranches} branch(es). Upgrade to add more branches.`}
      />
    </div>
  );
}

export default BranchLocationManager;
