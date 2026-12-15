'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { X, RotateCcw, Loader2 } from 'lucide-react';
import { MedicineMaster, Supplier, PurchaseReturnReason } from '@/types/medicine';
import { createPurchaseReturn } from '@/lib/medicineService';

interface PurchaseReturnModalProps {
  isOpen: boolean;
  onClose: () => void;
  clinicId: string;
  locationId: string;
  currencySymbol: string;
  medicines: MedicineMaster[];
  suppliers: Supplier[];
  onReturned: () => Promise<void> | void;
}

export function PurchaseReturnModal({
  isOpen,
  onClose,
  clinicId,
  locationId,
  currencySymbol,
  medicines,
  suppliers,
  onReturned,
}: PurchaseReturnModalProps) {
  const [selectedMedId, setSelectedMedId] = useState('');
  const [selectedBatchId, setSelectedBatchId] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [supplierName, setSupplierName] = useState('');
  const [returnQty, setReturnQty] = useState(1);
  const [reason, setReason] = useState<PurchaseReturnReason>('expired');
  const [creditAmount, setCreditAmount] = useState(0);
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const medsWithBatches = useMemo(
    () => medicines.filter((m) => (m.batches || []).some((b) => b.availableQuantity > 0)),
    [medicines]
  );

  const selectedMed = useMemo(
    () => medsWithBatches.find((m) => m.id === selectedMedId) || medsWithBatches[0],
    [medsWithBatches, selectedMedId]
  );

  const availableBatches = useMemo(
    () => (selectedMed?.batches || []).filter((b) => b.availableQuantity > 0),
    [selectedMed]
  );

  const selectedBatch = useMemo(
    () => availableBatches.find((b) => b.id === selectedBatchId) || availableBatches[0],
    [availableBatches, selectedBatchId]
  );

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg('');
    setNotes('');
    if (medsWithBatches.length > 0 && !selectedMedId) {
      setSelectedMedId(medsWithBatches[0].id);
    }
    if (suppliers.length > 0 && !supplierId) {
      setSupplierId(suppliers[0].id);
      setSupplierName(suppliers[0].name);
    }
  }, [isOpen, medsWithBatches, suppliers, selectedMedId, supplierId]);

  useEffect(() => {
    if (selectedBatch) {
      setSelectedBatchId(selectedBatch.id);
      const qty = Math.min(returnQty || 1, selectedBatch.availableQuantity);
      setReturnQty(qty);
      setCreditAmount(Number(((selectedBatch.purchasePrice || 0) * qty).toFixed(2)));
    }
  }, [selectedBatch?.id]);

  const handleSubmit = async () => {
    if (!selectedBatch) {
      setErrorMsg('Please select a medicine batch to return.');
      return;
    }
    if (returnQty <= 0 || returnQty > selectedBatch.availableQuantity) {
      setErrorMsg(`Return quantity must be between 1 and ${selectedBatch.availableQuantity}.`);
      return;
    }

    setErrorMsg('');
    setIsSubmitting(true);
    try {
      const res = await createPurchaseReturn({
        clinicId,
        locationId,
        batchId: selectedBatch.id,
        returnQty,
        supplierId: supplierId || undefined,
        supplierName: supplierName.trim() || 'Supplier',
        returnReason: reason,
        creditAmount,
        notes: notes.trim() || undefined,
      });

      if (!res.success) {
        setErrorMsg(res.error || 'Failed to record purchase return.');
        return;
      }

      await onReturned();
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
      <div className="bg-white rounded-2xl border border-[#ECEEF2] shadow-2xl w-full max-w-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-[#ECEEF2] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
              <RotateCcw className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[#16191E]">Purchase Return / Debit Note</h3>
              <p className="text-[11px] text-slate-500">
                Return expired or damaged batch stock to distributor.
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

        <div className="p-6 space-y-4">
          {errorMsg && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
              {errorMsg}
            </div>
          )}

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Medicine</label>
            <select
              value={selectedMed?.id || ''}
              onChange={(e) => {
                setSelectedMedId(e.target.value);
                setSelectedBatchId('');
              }}
              className="w-full h-9 px-3 rounded-xl border border-[#ECEEF2] bg-slate-50 text-xs outline-none focus:border-[#2563EB]"
            >
              {medsWithBatches.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.brandName} ({m.totalStock} {m.unit})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Batch &amp; Expiry
            </label>
            <select
              value={selectedBatch?.id || ''}
              onChange={(e) => setSelectedBatchId(e.target.value)}
              className="w-full h-9 px-3 rounded-xl border border-[#ECEEF2] bg-slate-50 text-xs outline-none focus:border-[#2563EB]"
            >
              {availableBatches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.batchNumber} • Exp: {b.expiryDate} ({b.availableQuantity} avail)
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Return Qty
              </label>
              <input
                type="number"
                min="1"
                max={selectedBatch?.availableQuantity || 1}
                value={returnQty}
                onChange={(e) => {
                  const q = Math.max(1, parseInt(e.target.value, 10) || 1);
                  setReturnQty(q);
                  if (selectedBatch) {
                    setCreditAmount(Number(((selectedBatch.purchasePrice || 0) * q).toFixed(2)));
                  }
                }}
                className="w-full h-9 px-3 rounded-xl border border-[#ECEEF2] bg-slate-50 text-xs tabular-nums outline-none focus:border-[#2563EB]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Reason</label>
              <select
                value={reason}
                onChange={(e) => setReason(e.target.value as PurchaseReturnReason)}
                className="w-full h-9 px-3 rounded-xl border border-[#ECEEF2] bg-slate-50 text-xs outline-none focus:border-[#2563EB]"
              >
                <option value="expired">Expired</option>
                <option value="near_expiry">Near Expiry</option>
                <option value="damaged">Damaged</option>
                <option value="excess">Excess Stock</option>
                <option value="other">Other</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Supplier
              </label>
              {suppliers.length > 0 ? (
                <select
                  value={supplierId}
                  onChange={(e) => {
                    setSupplierId(e.target.value);
                    const s = suppliers.find((sup) => sup.id === e.target.value);
                    setSupplierName(s?.name || '');
                  }}
                  className="w-full h-9 px-3 rounded-xl border border-[#ECEEF2] bg-slate-50 text-xs outline-none focus:border-[#2563EB]"
                >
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
                  placeholder="Supplier name"
                  className="w-full h-9 px-3 rounded-xl border border-[#ECEEF2] bg-slate-50 text-xs outline-none focus:border-[#2563EB]"
                />
              )}
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Credit Amount ({currencySymbol})
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={creditAmount}
                onChange={(e) => setCreditAmount(Math.max(0, parseFloat(e.target.value) || 0))}
                className="w-full h-9 px-3 rounded-xl border border-[#ECEEF2] bg-slate-50 text-xs tabular-nums outline-none focus:border-[#2563EB]"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Notes (Optional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Debit note reference or remarks"
              className="w-full h-9 px-3 rounded-xl border border-[#ECEEF2] bg-slate-50 text-xs outline-none focus:border-[#2563EB]"
            />
          </div>
        </div>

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
            disabled={isSubmitting || !selectedBatch}
            onClick={handleSubmit}
            className="px-5 py-2 rounded-full bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {isSubmitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RotateCcw className="w-3.5 h-3.5" />}
            <span>Confirm Return</span>
          </button>
        </div>
      </div>
    </div>
  );
}
