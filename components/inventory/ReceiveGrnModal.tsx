'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { X, PackageCheck, Loader2 } from 'lucide-react';
import {
  PurchaseOrder,
  PurchasePaymentMode,
  PurchasePaymentStatus,
  ReceiveGRNItemInput,
} from '@/types/medicine';
import { receivePurchaseOrderGrn } from '@/lib/medicineService';

interface ReceiveGrnModalProps {
  isOpen: boolean;
  onClose: () => void;
  po: PurchaseOrder | null;
  currencySymbol: string;
  onReceived: () => Promise<void> | void;
}

const GST_OPTIONS = [0, 5, 12, 18];

export function ReceiveGrnModal({
  isOpen,
  onClose,
  po,
  currencySymbol,
  onReceived,
}: ReceiveGrnModalProps) {
  const today = new Date().toISOString().slice(0, 10);
  const [invoiceNo, setInvoiceNo] = useState('');
  const [invoiceDate, setInvoiceDate] = useState(today);
  const [paymentMode, setPaymentMode] = useState<PurchasePaymentMode>('credit');
  const [paymentStatus, setPaymentStatus] = useState<PurchasePaymentStatus>('pending');
  const [paymentDueDate, setPaymentDueDate] = useState('');
  const [notes, setNotes] = useState('');
  const [allowExcess, setAllowExcess] = useState(false);
  const [lines, setLines] = useState<(ReceiveGRNItemInput & { pendingQty: number })[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!isOpen || !po) return;
    setErrorMsg('');
    setInvoiceNo('');
    setInvoiceDate(new Date().toISOString().slice(0, 10));
    setPaymentMode('credit');
    setPaymentStatus('pending');
    setPaymentDueDate('');
    setNotes('');
    setAllowExcess(false);

    const pendingLines = (po.items || [])
      .map((it) => {
        const pending = Math.max(0, it.orderedQty - it.receivedQty);
        return {
          purchase_order_item_id: it.id,
          medicine_id: it.medicineId,
          medicine_name: it.medicineName,
          batch_number: '',
          expiry_date: '',
          received_qty: pending,
          free_qty: Math.max(0, it.freeQty - it.receivedFreeQty),
          ptr: it.ptr || 0,
          discount_pct: it.discountPct || 0,
          gst_pct: it.gstPct || 0,
          mrp: it.ptr ? Number((it.ptr * 1.25).toFixed(2)) : 0,
          selling_price: it.ptr ? Number((it.ptr * 1.25).toFixed(2)) : 0,
          pendingQty: pending,
        };
      })
      .filter((l) => l.pendingQty > 0);

    setLines(pendingLines);
  }, [isOpen, po]);

  const updateLine = (idx: number, patch: Partial<ReceiveGRNItemInput>) => {
    setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, ...patch } : l)));
  };

  const totals = useMemo(() => {
    let subtotal = 0;
    let discount = 0;
    let tax = 0;
    let grand = 0;
    for (const it of lines) {
      const base = (Number(it.received_qty) || 0) * (Number(it.ptr) || 0);
      const disc = base * ((Number(it.discount_pct) || 0) / 100);
      const gst = (base - disc) * ((Number(it.gst_pct) || 0) / 100);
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
  }, [lines]);

  const handleConfirm = async () => {
    if (!po) return;
    if (!invoiceNo.trim()) {
      setErrorMsg('Supplier Invoice / Bill Number is required.');
      return;
    }

    const activeLines = lines.filter((l) => l.received_qty + l.free_qty > 0);
    if (activeLines.length === 0) {
      setErrorMsg('Enter received quantity for at least one line item.');
      return;
    }

    for (const l of activeLines) {
      if (!l.batch_number.trim()) {
        setErrorMsg(`Batch number is required for ${l.medicine_name}.`);
        return;
      }
      if (!l.expiry_date) {
        setErrorMsg(`Expiry date is required for ${l.medicine_name}.`);
        return;
      }
    }

    setErrorMsg('');
    setIsSubmitting(true);
    try {
      const res = await receivePurchaseOrderGrn({
        clinicId: po.clinicId,
        locationId: po.locationId,
        purchaseOrderId: po.id,
        supplierInvoiceNo: invoiceNo.trim(),
        supplierInvoiceDate: invoiceDate,
        paymentMode,
        paymentStatus: paymentMode === 'credit' ? paymentStatus : 'paid',
        paymentDueDate: paymentMode === 'credit' ? paymentDueDate || undefined : undefined,
        notes: notes.trim() || undefined,
        allowExcess,
        items: activeLines.map(({ pendingQty: _p, ...rest }) => rest),
      });

      if (!res.success) {
        setErrorMsg(res.error || 'Failed to confirm GRN.');
        return;
      }

      await onReceived();
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen || !po) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
      <div className="bg-white rounded-2xl border border-[#ECEEF2] shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#ECEEF2] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <PackageCheck className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[#16191E]">
                Receive Stock (GRN) • {po.poNumber}
              </h3>
              <p className="text-[11px] text-slate-500">
                Supplier: {po.supplierName} — Adds batches directly to FEFO pharmacy stock.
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

          {/* Invoice & Payment */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Supplier Invoice No *
              </label>
              <input
                type="text"
                value={invoiceNo}
                onChange={(e) => setInvoiceNo(e.target.value)}
                placeholder="e.g. INV-2026-881"
                className="w-full h-9 px-3 rounded-xl border border-[#ECEEF2] bg-slate-50 text-xs outline-none focus:border-[#2563EB]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Invoice Date
              </label>
              <input
                type="date"
                value={invoiceDate}
                onChange={(e) => setInvoiceDate(e.target.value)}
                className="w-full h-9 px-3 rounded-xl border border-[#ECEEF2] bg-slate-50 text-xs outline-none focus:border-[#2563EB]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Payment Mode
              </label>
              <select
                value={paymentMode}
                onChange={(e) => {
                  const m = e.target.value as PurchasePaymentMode;
                  setPaymentMode(m);
                  setPaymentStatus(m === 'credit' ? 'pending' : 'paid');
                }}
                className="w-full h-9 px-3 rounded-xl border border-[#ECEEF2] bg-slate-50 text-xs outline-none focus:border-[#2563EB]"
              >
                <option value="credit">Credit (Payable)</option>
                <option value="cash">Cash</option>
                <option value="upi">UPI</option>
                <option value="bank">Bank Transfer</option>
                <option value="card">Card</option>
              </select>
            </div>

            {paymentMode === 'credit' && (
              <>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Payment Status
                  </label>
                  <select
                    value={paymentStatus}
                    onChange={(e) => setPaymentStatus(e.target.value as PurchasePaymentStatus)}
                    className="w-full h-9 px-3 rounded-xl border border-[#ECEEF2] bg-slate-50 text-xs outline-none focus:border-[#2563EB]"
                  >
                    <option value="pending">Pending</option>
                    <option value="partial">Partial</option>
                    <option value="paid">Paid</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Credit Due Date
                  </label>
                  <input
                    type="date"
                    value={paymentDueDate}
                    onChange={(e) => setPaymentDueDate(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl border border-[#ECEEF2] bg-slate-50 text-xs outline-none focus:border-[#2563EB]"
                  />
                </div>
              </>
            )}
          </div>

          {/* GRN Batch Lines */}
          <div className="border border-[#ECEEF2] rounded-xl overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-[10px] text-slate-500 uppercase">
                <tr>
                  <th className="text-left px-3 py-2.5 font-semibold">Medicine (Pending)</th>
                  <th className="text-left px-2 py-2.5 font-semibold w-28">Batch No *</th>
                  <th className="text-left px-2 py-2.5 font-semibold w-32">Expiry *</th>
                  <th className="text-center px-2 py-2.5 font-semibold w-18">Rec Qty</th>
                  <th className="text-center px-2 py-2.5 font-semibold w-16">Free</th>
                  <th className="text-right px-2 py-2.5 font-semibold w-20">PTR</th>
                  <th className="text-center px-2 py-2.5 font-semibold w-16">GST</th>
                  <th className="text-right px-2 py-2.5 font-semibold w-20">MRP</th>
                  <th className="text-right px-3 py-2.5 font-semibold w-22">Sell Price</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {lines.map((l, idx) => (
                  <tr key={`${l.purchase_order_item_id || idx}`}>
                    <td className="px-3 py-2">
                      <div className="font-semibold text-slate-800">{l.medicine_name}</div>
                      <div className="text-[10px] text-slate-400">Pending: {l.pendingQty}</div>
                    </td>
                    <td className="px-2 py-2">
                      <input
                        type="text"
                        value={l.batch_number}
                        onChange={(e) => updateLine(idx, { batch_number: e.target.value })}
                        placeholder="BATCH-01"
                        className="w-full h-7 px-2 rounded-lg border border-slate-200 uppercase"
                      />
                    </td>
                    <td className="px-2 py-2">
                      <input
                        type="date"
                        value={l.expiry_date}
                        onChange={(e) => updateLine(idx, { expiry_date: e.target.value })}
                        className="w-full h-7 px-2 rounded-lg border border-slate-200"
                      />
                    </td>
                    <td className="px-2 py-2">
                      <input
                        type="number"
                        min="0"
                        max={allowExcess ? undefined : l.pendingQty}
                        value={l.received_qty}
                        onChange={(e) =>
                          updateLine(idx, { received_qty: Math.max(0, parseInt(e.target.value, 10) || 0) })
                        }
                        className="w-full h-7 px-1.5 text-center rounded-lg border border-slate-200 tabular-nums"
                      />
                    </td>
                    <td className="px-2 py-2">
                      <input
                        type="number"
                        min="0"
                        value={l.free_qty}
                        onChange={(e) =>
                          updateLine(idx, { free_qty: Math.max(0, parseInt(e.target.value, 10) || 0) })
                        }
                        className="w-full h-7 px-1.5 text-center rounded-lg border border-slate-200 tabular-nums"
                      />
                    </td>
                    <td className="px-2 py-2">
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={l.ptr}
                        onChange={(e) =>
                          updateLine(idx, { ptr: Math.max(0, parseFloat(e.target.value) || 0) })
                        }
                        className="w-full h-7 px-2 text-right rounded-lg border border-slate-200 tabular-nums"
                      />
                    </td>
                    <td className="px-2 py-2">
                      <select
                        value={l.gst_pct}
                        onChange={(e) => updateLine(idx, { gst_pct: parseFloat(e.target.value) || 0 })}
                        className="w-full h-7 px-1 rounded-lg border border-slate-200 bg-white"
                      >
                        {GST_OPTIONS.map((g) => (
                          <option key={g} value={g}>
                            {g}%
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-2 py-2">
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={l.mrp}
                        onChange={(e) =>
                          updateLine(idx, { mrp: Math.max(0, parseFloat(e.target.value) || 0) })
                        }
                        className="w-full h-7 px-2 text-right rounded-lg border border-slate-200 tabular-nums"
                      />
                    </td>
                    <td className="px-3 py-2">
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={l.selling_price}
                        onChange={(e) =>
                          updateLine(idx, { selling_price: Math.max(0, parseFloat(e.target.value) || 0) })
                        }
                        className="w-full h-7 px-2 text-right rounded-lg border border-slate-200 tabular-nums"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Options & Summary */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
            <div className="space-y-2.5">
              <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowExcess}
                  onChange={(e) => setAllowExcess(e.target.checked)}
                  className="rounded border-slate-300"
                />
                <span>Allow excess quantity above ordered quantity</span>
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="GRN remarks (optional)"
                className="w-full h-9 px-3 rounded-xl border border-[#ECEEF2] bg-slate-50 text-xs outline-none focus:border-[#2563EB]"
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
                <span>Net Invoice Total</span>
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
            onClick={handleConfirm}
            className="px-5 py-2 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {isSubmitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <PackageCheck className="w-3.5 h-3.5" />}
            <span>Confirm GRN &amp; Stock In</span>
          </button>
        </div>
      </div>
    </div>
  );
}
