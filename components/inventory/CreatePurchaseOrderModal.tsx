'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { X, Plus, Trash2, Search, Loader2, ClipboardList, Send, Save } from 'lucide-react';
import {
  MedicineMaster,
  Supplier,
  CreatePurchaseOrderItemInput,
} from '@/types/medicine';
import { createPurchaseOrder } from '@/lib/medicineService';

interface CreatePurchaseOrderModalProps {
  isOpen: boolean;
  onClose: () => void;
  clinicId: string;
  locationId: string;
  currencySymbol: string;
  medicines: MedicineMaster[];
  suppliers: Supplier[];
  initialMedicines?: MedicineMaster[];
  onCreated: () => Promise<void> | void;
}

const GST_OPTIONS = [0, 5, 12, 18];

export function CreatePurchaseOrderModal({
  isOpen,
  onClose,
  clinicId,
  locationId,
  currencySymbol,
  medicines,
  suppliers,
  initialMedicines = [],
  onCreated,
}: CreatePurchaseOrderModalProps) {
  const today = new Date().toISOString().slice(0, 10);
  const [selectedSupplierId, setSelectedSupplierId] = useState<string>('');
  const [supplierName, setSupplierName] = useState<string>('');
  const [supplierPhone, setSupplierPhone] = useState<string>('');
  const [supplierGstin, setSupplierGstin] = useState<string>('');
  const [poDate, setPoDate] = useState<string>(today);
  const [expectedDate, setExpectedDate] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [medSearch, setMedSearch] = useState<string>('');
  const [items, setItems] = useState<CreatePurchaseOrderItemInput[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg('');
    setMedSearch('');
    setNotes('');
    setPoDate(new Date().toISOString().slice(0, 10));
    setExpectedDate('');

    const cleanPhone = (phone?: string | null) => {
      const p = (phone || '').trim();
      return p && !p.includes('@') ? p : '';
    };

    if (suppliers.length > 0 && !selectedSupplierId) {
      setSelectedSupplierId(suppliers[0].id);
      setSupplierName(suppliers[0].name);
      setSupplierPhone(cleanPhone(suppliers[0].phone));
      setSupplierGstin(suppliers[0].gstin || '');
    }

    if (initialMedicines.length > 0) {
      setItems(
        initialMedicines.map((m) => ({
          medicineId: m.id,
          medicineName: m.brandName,
          unitPack: m.unit || 'Strips',
          orderedQty: Math.max(10, (m.minimumStockLevel || 20) * 2 - m.totalStock),
          freeQty: 0,
          ptr: m.lastPurchasePrice || (m.sellingPrice ? Number((m.sellingPrice * 0.7).toFixed(2)) : 0),
          discountPct: 0,
          gstPct: 12,
        }))
      );
    } else {
      setItems([]);
    }
  }, [isOpen, initialMedicines, suppliers, selectedSupplierId]);

  const handleSelectSupplier = (id: string) => {
    setSelectedSupplierId(id);
    const found = suppliers.find((s) => s.id === id);
    if (found) {
      const p = (found.phone || '').trim();
      setSupplierName(found.name);
      setSupplierPhone(p && !p.includes('@') ? p : '');
      setSupplierGstin(found.gstin || '');
    } else {
      setSupplierName('');
      setSupplierPhone('');
      setSupplierGstin('');
    }
  };

  const filteredMedMatches = useMemo(() => {
    const q = medSearch.trim().toLowerCase();
    if (!q) return [];
    const existingIds = new Set(items.map((it) => it.medicineId));
    return medicines
      .filter(
        (m) =>
          !existingIds.has(m.id) &&
          (m.brandName.toLowerCase().includes(q) ||
            m.genericName.toLowerCase().includes(q) ||
            (m.sku || '').toLowerCase().includes(q))
      )
      .slice(0, 8);
  }, [medSearch, medicines, items]);

  const addMedicineLine = (m: MedicineMaster) => {
    setItems((prev) => [
      ...prev,
      {
        medicineId: m.id,
        medicineName: m.brandName,
        unitPack: m.unit || 'Strips',
        orderedQty: Math.max(10, m.minimumStockLevel || 20),
        freeQty: 0,
        ptr: m.lastPurchasePrice || (m.sellingPrice ? Number((m.sellingPrice * 0.7).toFixed(2)) : 0),
        discountPct: 0,
        gstPct: 12,
      },
    ]);
    setMedSearch('');
  };

  const updateLine = (idx: number, patch: Partial<CreatePurchaseOrderItemInput>) => {
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  };

  const removeLine = (idx: number) => {
    setItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const totals = useMemo(() => {
    let subtotal = 0;
    let discount = 0;
    let tax = 0;
    let grand = 0;
    for (const it of items) {
      const base = (Number(it.orderedQty) || 0) * (Number(it.ptr) || 0);
      const disc = base * ((Number(it.discountPct) || 0) / 100);
      const gst = (base - disc) * ((Number(it.gstPct) || 0) / 100);
      subtotal += base;
      discount += disc;
      tax += gst;
      grand += base - disc + gst;
    }
    return {
      subtotal: Number(subtotal.toFixed(2)),
      discount: Number(discount.toFixed(2)),
      tax: Number(tax.toFixed(2)),
      grand: Number(grand.toFixed(2)),
    };
  }, [items]);

  const handleSubmit = async (status: 'draft' | 'ordered') => {
    if (!supplierName.trim()) {
      setErrorMsg('Please select or enter a supplier name.');
      return;
    }
    if (items.length === 0) {
      setErrorMsg('Please add at least one medicine to the Purchase Order.');
      return;
    }
    setErrorMsg('');
    setIsSubmitting(true);
    try {
      const res = await createPurchaseOrder({
        clinicId,
        locationId,
        supplierId: selectedSupplierId || undefined,
        supplierName: supplierName.trim(),
        supplierGstin: supplierGstin.trim() || undefined,
        supplierPhone: supplierPhone.trim() || undefined,
        poDate,
        expectedDeliveryDate: expectedDate || undefined,
        status,
        notes: notes.trim() || undefined,
        items,
      });
      if (!res.success) {
        setErrorMsg(res.error || 'Failed to save Purchase Order.');
        return;
      }
      await onCreated();
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
      <div className="bg-white rounded-2xl border border-[#ECEEF2] shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#ECEEF2] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-[#2563EB] flex items-center justify-center">
              <ClipboardList className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[#16191E]">Create Purchase Order (PO)</h3>
              <p className="text-[11px] text-slate-500">
                Stock is added only when goods arrive and GRN is confirmed.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-500 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {errorMsg && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
              {errorMsg}
            </div>
          )}

          {/* Supplier & Dates */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Supplier / Distributor *
              </label>
              {suppliers.length > 0 ? (
                <select
                  value={selectedSupplierId}
                  onChange={(e) => handleSelectSupplier(e.target.value)}
                  className="w-full h-9 px-3 rounded-xl border border-[#ECEEF2] bg-slate-50 text-xs font-medium text-slate-800 outline-none focus:border-[#2563EB]"
                >
                  <option value="">-- Custom Supplier --</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={supplierName}
                  onChange={(e) => setSupplierName(e.target.value)}
                  placeholder="Distributor name"
                  className="w-full h-9 px-3 rounded-xl border border-[#ECEEF2] bg-slate-50 text-xs outline-none focus:border-[#2563EB]"
                />
              )}
            </div>

            {!selectedSupplierId && suppliers.length > 0 && (
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Supplier Name *
                </label>
                <input
                  type="text"
                  value={supplierName}
                  onChange={(e) => setSupplierName(e.target.value)}
                  placeholder="Enter supplier name"
                  className="w-full h-9 px-3 rounded-xl border border-[#ECEEF2] bg-slate-50 text-xs outline-none focus:border-[#2563EB]"
                />
              </div>
            )}

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Supplier Phone
              </label>
              <input
                type="text"
                value={supplierPhone}
                onChange={(e) => setSupplierPhone(e.target.value)}
                placeholder="+91 ..."
                className="w-full h-9 px-3 rounded-xl border border-[#ECEEF2] bg-slate-50 text-xs outline-none focus:border-[#2563EB]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                PO Date
              </label>
              <input
                type="date"
                value={poDate}
                onChange={(e) => setPoDate(e.target.value)}
                className="w-full h-9 px-3 rounded-xl border border-[#ECEEF2] bg-slate-50 text-xs outline-none focus:border-[#2563EB]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Expected Delivery
              </label>
              <input
                type="date"
                value={expectedDate}
                onChange={(e) => setExpectedDate(e.target.value)}
                className="w-full h-9 px-3 rounded-xl border border-[#ECEEF2] bg-slate-50 text-xs outline-none focus:border-[#2563EB]"
              />
            </div>
          </div>

          {/* Add Medicine Search */}
          <div className="relative">
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Add Medicine to Order
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={medSearch}
                onChange={(e) => setMedSearch(e.target.value)}
                placeholder="Search medicine by brand, generic, or SKU..."
                className="w-full h-9 pl-9 pr-3 rounded-xl border border-[#ECEEF2] bg-slate-50 text-xs outline-none focus:border-[#2563EB] focus:bg-white"
              />
            </div>
            {filteredMedMatches.length > 0 && (
              <div className="absolute z-20 mt-1 w-full bg-white rounded-xl border border-slate-200 shadow-lg max-h-48 overflow-y-auto divide-y divide-slate-100">
                {filteredMedMatches.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => addMedicineLine(m)}
                    className="w-full px-3.5 py-2 text-left hover:bg-blue-50 flex items-center justify-between text-xs cursor-pointer"
                  >
                    <div>
                      <span className="font-semibold text-slate-800">{m.brandName}</span>
                      <span className="text-slate-400 ml-2">{m.genericName}</span>
                    </div>
                    <span className="text-[11px] font-medium text-[#2563EB] inline-flex items-center gap-1">
                      <Plus className="w-3 h-3" /> Add ({m.totalStock} {m.unit} left)
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* PO Line Items Table */}
          <div className="border border-[#ECEEF2] rounded-xl overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-[11px] text-slate-500 uppercase">
                <tr>
                  <th className="text-left px-3 py-2.5 font-semibold">Medicine</th>
                  <th className="text-center px-2 py-2.5 font-semibold w-20">Qty</th>
                  <th className="text-center px-2 py-2.5 font-semibold w-16">Free</th>
                  <th className="text-right px-2 py-2.5 font-semibold w-24">PTR ({currencySymbol})</th>
                  <th className="text-center px-2 py-2.5 font-semibold w-18">Disc %</th>
                  <th className="text-center px-2 py-2.5 font-semibold w-20">GST %</th>
                  <th className="text-right px-3 py-2.5 font-semibold w-24">Total</th>
                  <th className="w-10"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                      Search and add medicines above, or launch from the Low-Stock Shortbook.
                    </td>
                  </tr>
                ) : (
                  items.map((it, idx) => {
                    const base = (it.orderedQty || 0) * (it.ptr || 0);
                    const disc = base * ((it.discountPct || 0) / 100);
                    const tax = (base - disc) * ((it.gstPct || 0) / 100);
                    const lineTotal = base - disc + tax;
                    return (
                      <tr key={`${it.medicineId || it.medicineName}-${idx}`}>
                        <td className="px-3 py-2">
                          <div className="font-semibold text-slate-800">{it.medicineName}</div>
                          <div className="text-[10px] text-slate-400">{it.unitPack}</div>
                        </td>
                        <td className="px-2 py-2">
                          <input
                            type="number"
                            min="1"
                            value={it.orderedQty}
                            onChange={(e) =>
                              updateLine(idx, { orderedQty: Math.max(1, parseInt(e.target.value, 10) || 1) })
                            }
                            className="w-full h-7 px-2 text-center rounded-lg border border-slate-200 tabular-nums"
                          />
                        </td>
                        <td className="px-2 py-2">
                          <input
                            type="number"
                            min="0"
                            value={it.freeQty}
                            onChange={(e) =>
                              updateLine(idx, { freeQty: Math.max(0, parseInt(e.target.value, 10) || 0) })
                            }
                            className="w-full h-7 px-2 text-center rounded-lg border border-slate-200 tabular-nums"
                          />
                        </td>
                        <td className="px-2 py-2">
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={it.ptr}
                            onChange={(e) =>
                              updateLine(idx, { ptr: Math.max(0, parseFloat(e.target.value) || 0) })
                            }
                            className="w-full h-7 px-2 text-right rounded-lg border border-slate-200 tabular-nums"
                          />
                        </td>
                        <td className="px-2 py-2">
                          <input
                            type="number"
                            min="0"
                            max="100"
                            step="0.5"
                            value={it.discountPct}
                            onChange={(e) =>
                              updateLine(idx, { discountPct: Math.max(0, Math.min(100, parseFloat(e.target.value) || 0)) })
                            }
                            className="w-full h-7 px-2 text-center rounded-lg border border-slate-200 tabular-nums"
                          />
                        </td>
                        <td className="px-2 py-2">
                          <select
                            value={it.gstPct}
                            onChange={(e) => updateLine(idx, { gstPct: parseFloat(e.target.value) || 0 })}
                            className="w-full h-7 px-1.5 rounded-lg border border-slate-200 bg-white"
                          >
                            {GST_OPTIONS.map((g) => (
                              <option key={g} value={g}>
                                {g}%
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-3 py-2 text-right font-semibold text-slate-800 tabular-nums">
                          {currencySymbol}{lineTotal.toFixed(2)}
                        </td>
                        <td className="px-2 py-2 text-center">
                          <button
                            type="button"
                            onClick={() => removeLine(idx)}
                            className="text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Notes & Totals */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Order Notes / Delivery Instructions
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g., Cold chain required / deliver before 4 PM"
                className="w-full px-3 py-2 rounded-xl border border-[#ECEEF2] bg-slate-50 text-xs outline-none focus:border-[#2563EB]"
              />
            </div>

            <div className="bg-slate-50 rounded-xl border border-[#ECEEF2] p-3.5 space-y-1 text-xs">
              <div className="flex justify-between text-slate-500">
                <span>Subtotal</span>
                <span className="tabular-nums">{currencySymbol}{totals.subtotal.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-slate-500">
                <span>Discount</span>
                <span className="tabular-nums text-emerald-700">-{currencySymbol}{totals.discount.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-slate-500">
                <span>GST</span>
                <span className="tabular-nums">{currencySymbol}{totals.tax.toFixed(2)}</span>
              </div>
              <div className="flex justify-between font-bold text-sm text-[#16191E] pt-1.5 border-t border-slate-200">
                <span>Estimated PO Total</span>
                <span className="tabular-nums">{currencySymbol}{totals.grand.toFixed(2)}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-[#ECEEF2] bg-slate-50/70 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-full border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => handleSubmit('draft')}
            className="px-4 py-2 rounded-full border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Save Draft</span>
          </button>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => handleSubmit('ordered')}
            className="px-5 py-2 rounded-full bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {isSubmitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            <span>Issue Order</span>
          </button>
        </div>
      </div>
    </div>
  );
}
