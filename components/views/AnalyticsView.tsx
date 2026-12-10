'use client';

import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { motion } from 'framer-motion';
import Chart, { ChartConfiguration, ChartType, Plugin, ScriptableContext } from 'chart.js/auto';
import {
  Users,
  Clock,
  MessageSquare,
  TrendingUp,
  TrendingDown,
  BarChart3,
  AlertCircle,
  Sparkles,
  Calendar,
  Activity,
  Building2,
  Pill,
  IndianRupee,
  Boxes,
  RefreshCw,
  Stethoscope,
  UserPlus,
  CalendarX,
  UserX,
  Link2,
  Gauge,
  X,
  Search,
  FileSpreadsheet,
  FileText,
  Eye,
  Phone,
  Printer,
  Download,
} from 'lucide-react';
import { Patient } from '@/types';
import { useClinic } from '@/context/ClinicContext';
import { getCurrencySymbol } from '@/lib/utils';
import { AnimatedCounter } from '@/components/common/AnimatedCounter';
import { NumberedPagination } from '@/components/ui/pagination';
import { staggerContainer, fadeScale } from '@/lib/constants';
import { fetchFullAnalyticsDashboardDb } from '@/lib/supabaseService';
import { enterpriseCLMSService } from '@/lib/enterpriseCLMSService';
import { supabase } from '@/lib/supabaseClient';
import { getTodayIST } from '@/lib/utils';
import { EcgActionLoader } from '@/components/loading/EcgActionLoader';

interface AnalyticsViewProps {
  totalPatientsCount: number;
  queue?: Patient[];
  cancelledAppointments?: Patient[];
  searchQuery?: string;
  onSearchChange?: (q: string) => void;
  locationId?: string;
  clinicId?: string;
  branchName?: string;
}

type AnalyticsTab = 'footfall' | 'clinical' | 'queue' | 'doctors';
type PeriodDays = 7 | 30 | 180;

interface SelectOption {
  id: string;
  name: string;
}

interface DoctorOption extends SelectOption {
  dailyQuota: number;
}

interface NormalizedAppointment {
  id: string;
  patientId: string;
  patientName: string;
  phone: string;
  branchId: string;
  doctorId: string;
  status: string;
  isCompleted: boolean;
  isCancelled: boolean;
  isNoShow: boolean;
  cancellationReason: string | null;
  channel: 'walkin' | 'whatsapp';
  year: number;
  month: number;
  day: number;
  monthKey: string;
  dateKey: string;
  hour: number | null;
  durationMins: number | null;
  durationSource: 'measured' | 'recorded' | null;
  diagnosis: string | null;
  isLate: boolean;
  patientAge?: number | null;
  patientGender?: string;
  clinicalNotes?: string;
  medications?: string[];
  scheduledTimeIso?: string;
  nextVisitDate?: string | null;
}

interface PharmacySaleEvent {
  dateKey: string;
  branchId: string;
  doctorId: string;
  molecule: string;
  qty: number;
  revenue: number | null;
  cost: number | null;
}

interface PharmacyStockRow {
  branchId: string;
  molecule: string;
  unitsOnHand: number;
  stockValue: number | null;
}

interface WaLinkRecord {
  dateKey: string;
  branchId: string;
  booked: boolean;
}

interface LeaveRecord {
  dateKey: string;
  doctorId: string;
  doctorName: string;
  type: string;
  upcoming: boolean;
}

interface MonthlyBucket {
  monthKey: string;
  shortLabel: string;
  fullLabel: string;
  walkin: number;
  whatsapp: number;
  total: number;
  whatsappSharePct: number;
  momGrowthPct: number | null;
}

interface HourlyBucket {
  hour: number;
  label: string;
  shortLabel: string;
  walkin: number;
  whatsapp: number;
  total: number;
}

const PERIOD_OPTIONS: Array<{ id: PeriodDays; label: string }> = [
  { id: 7, label: 'Last 7 Days' },
  { id: 30, label: 'Last 30 Days' },
  { id: 180, label: 'Last 6 Months' },
];

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const SERIES_PALETTE = ['#2563EB', '#10B981', '#F59E0B', '#6366F1', '#EC4899', '#14B8A6', '#94A3B8'];
const CANCEL_PALETTE = ['#F43F5E', '#FB7185', '#F59E0B', '#6366F1', '#8B5CF6', '#94A3B8'];
const DAY_MS = 86_400_000;
const DOCTOR_TABLE_PAGE_SIZE = 5;

function downloadCsv(filename: string, rows: Record<string, unknown>[]) {
  if (!rows.length || typeof window === 'undefined') return;
  const keys = Object.keys(rows[0]);
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = [keys.join(','), ...rows.map((r) => keys.map((k) => esc(r[k])).join(','))].join('\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function downloadExcel(filename: string, sheetName: string, rows: Record<string, unknown>[]) {
  if (!rows.length) return;
  try {
    const XLSX = await import('xlsx');
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
    XLSX.writeFile(wb, filename);
  } catch (err) {
    console.error('Excel export failed:', err);
  }
}

function printTableReport(
  title: string,
  subtitle: string,
  rows: Record<string, unknown>[],
  generatedDate: string
) {
  if (!rows.length || typeof window === 'undefined') return;
  const printWin = window.open('', '_blank', 'width=1050,height=760');
  if (!printWin) return;
  const keys = Object.keys(rows[0]);
  const esc = (v: unknown) =>
    String(v ?? '—')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const headHtml = keys.map((k) => `<th>${esc(k)}</th>`).join('');
  const bodyHtml = rows
    .map((r) => `<tr>${keys.map((k) => `<td>${esc(r[k])}</td>`).join('')}</tr>`)
    .join('');

  printWin.document.write(`<!doctype html>
    <html>
      <head>
        <title>${esc(title)} (${esc(generatedDate)})</title>
        <style>
          @page { size: landscape; margin: 12mm; }
          body { font-family: Arial, Helvetica, sans-serif; color: #16191E; margin: 0; padding: 16px; }
          .hdr { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #E2E8F0; padding-bottom: 10px; margin-bottom: 14px; }
          .hdr h1 { margin: 0; font-size: 18px; }
          .hdr p { margin: 4px 0 0; font-size: 11px; color: #64748B; }
          .meta { text-align: right; font-size: 11px; color: #475569; }
          table { width: 100%; border-collapse: collapse; font-size: 11px; }
          th { background: #F8FAFC; color: #475569; text-align: left; padding: 7px 8px; border-bottom: 1px solid #CBD5E1; font-size: 10px; text-transform: uppercase; }
          td { padding: 7px 8px; border-bottom: 1px solid #E2E8F0; vertical-align: top; }
        </style>
      </head>
      <body>
        <div class="hdr">
          <div>
            <h1>${esc(title)}</h1>
            <p>${esc(subtitle)}</p>
          </div>
          <div class="meta">
            <div>Generated: ${esc(generatedDate)}</div>
            <div>Rows: ${rows.length}</div>
          </div>
        </div>
        <table>
          <thead><tr>${headHtml}</tr></thead>
          <tbody>${bodyHtml}</tbody>
        </table>
        <script>window.onload = function() { window.print(); };</script>
      </body>
    </html>`);
  printWin.document.close();
}

function InventoryExportActions({
  title,
  subtitle,
  filePrefix,
  sheetName,
  rows,
  todayIST,
}: {
  title: string;
  subtitle: string;
  filePrefix: string;
  sheetName: string;
  rows: Record<string, unknown>[];
  todayIST: string;
}) {
  const disabled = rows.length === 0;
  return (
    <div className="flex items-center gap-1.5 flex-shrink-0">
      <button
        type="button"
        onClick={() => void downloadExcel(`${filePrefix}-${todayIST}.xlsx`, sheetName, rows)}
        disabled={disabled}
        title="Download Excel"
        aria-label={`Download ${title} Excel`}
        className="p-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100/70 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
      >
        <FileSpreadsheet className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onClick={() => printTableReport(title, subtitle, rows, todayIST)}
        disabled={disabled}
        title="Download PDF"
        aria-label={`Download ${title} PDF`}
        className="p-1.5 rounded-lg border border-blue-200 bg-blue-50 text-[#2563EB] hover:bg-blue-100/70 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
      >
        <FileText className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onClick={() => printTableReport(title, subtitle, rows, todayIST)}
        disabled={disabled}
        title="Print"
        aria-label={`Print ${title}`}
        className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-[#2563EB] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
      >
        <Printer className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onClick={() => downloadCsv(`${filePrefix}-${todayIST}.csv`, rows)}
        disabled={disabled}
        title="Download CSV"
        aria-label={`Download ${title} CSV`}
        className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-[#2563EB] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
      >
        <Download className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

function getPaginatedSlice<T>(rows: T[], currentPage: number, pageSize: number) {
  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const start = (safePage - 1) * pageSize;
  return {
    rows: rows.slice(start, start + pageSize),
    currentPage: safePage,
    totalPages,
    startIndex: rows.length === 0 ? 0 : start + 1,
    endIndex: Math.min(start + pageSize, rows.length),
  };
}

function DoctorTablePagination({
  currentPage,
  totalPages,
  totalItems,
  startIndex,
  endIndex,
  itemName,
  onPageChange,
}: {
  currentPage: number;
  totalPages: number;
  totalItems: number;
  startIndex: number;
  endIndex: number;
  itemName: string;
  onPageChange: (page: number) => void;
}) {
  if (totalItems <= DOCTOR_TABLE_PAGE_SIZE) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 pt-3 border-t border-slate-100">
      <span className="text-[11px] font-medium text-slate-500 whitespace-nowrap">
        Showing {startIndex}–{endIndex} of {totalItems} {itemName}
      </span>
      <NumberedPagination
        currentPage={currentPage}
        totalPages={totalPages}
        totalItems={totalItems}
        itemsPerPage={DOCTOR_TABLE_PAGE_SIZE}
        itemName={itemName}
        onPageChange={onPageChange}
        className="mt-0 pt-0 border-t-0 w-auto sm:mx-0 justify-end"
      />
    </div>
  );
}

function formatMonthKey(year: number, month1To12: number): string {
  return `${year}-${String(month1To12).padStart(2, '0')}`;
}

function formatCurrencyValue(value: number, symbol: string): string {
  const locale = symbol === '₹' ? 'en-IN' : 'en-US';
  return `${symbol}${Math.round(value).toLocaleString(locale)}`;
}

function formatHoursMins(totalMinutes: number): string {
  const mins = Math.max(0, Math.round(totalMinutes));
  return `${Math.floor(mins / 60)}h ${mins % 60}m`;
}

function formatCompactBranchHeader(name: string, allNames: string[]): string {
  const splitParts = allNames.map((n) => {
    const idx = n.search(/\s[-–—]\s/);
    return idx > 0 ? { prefix: n.slice(0, idx).trim().toLowerCase(), short: n.slice(idx + 3).trim() } : null;
  });
  const firstPrefix = splitParts[0]?.prefix;
  if (firstPrefix && splitParts.every((p) => p && p.prefix === firstPrefix && p.short.length > 0)) {
    const idx = name.search(/\s[-–—]\s/);
    if (idx > 0) return name.slice(idx + 3).trim();
  }
  return name;
}

function ageInDays(anchorYmd: string, targetYmd: string): number {
  const a = Date.parse(`${anchorYmd}T00:00:00Z`);
  const b = Date.parse(`${targetYmd}T00:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b)) return 9999;
  return Math.round((a - b) / DAY_MS);
}

function shiftDateYmd(anchorYmd: string, deltaDays: number): string {
  const ms = Date.parse(`${anchorYmd}T00:00:00Z`);
  if (Number.isNaN(ms)) return anchorYmd;
  return new Date(ms + deltaDays * DAY_MS).toISOString().slice(0, 10);
}

function getTrailingMonths(
  anchorYmd: string,
  count: number
): Array<{ year: number; month: number; monthKey: string; shortLabel: string; fullLabel: string }> {
  const [yStr, mStr] = anchorYmd.split('-');
  const anchorYear = Number(yStr) || new Date().getFullYear();
  const anchorMonth = Number(mStr) || new Date().getMonth() + 1;

  const list: Array<{ year: number; month: number; monthKey: string; shortLabel: string; fullLabel: string }> = [];
  for (let offset = count - 1; offset >= 0; offset--) {
    const d = new Date(Date.UTC(anchorYear, anchorMonth - 1 - offset, 1));
    const y = d.getUTCFullYear();
    const m = d.getUTCMonth() + 1;
    const monthName = MONTH_SHORT[m - 1] || 'M';
    list.push({
      year: y,
      month: m,
      monthKey: formatMonthKey(y, m),
      shortLabel: monthName,
      fullLabel: `${monthName} ${y}`,
    });
  }
  return list;
}

function getSixMonthsStartIso(anchorYmd: string): string {
  const [yStr, mStr] = anchorYmd.split('-');
  const anchorYear = Number(yStr) || new Date().getFullYear();
  const anchorMonth = Number(mStr) || new Date().getMonth() + 1;
  const start = new Date(Date.UTC(anchorYear, anchorMonth - 6, 1));
  const y = start.getUTCFullYear();
  const m = String(start.getUTCMonth() + 1).padStart(2, '0');
  return `${y}-${m}-01T00:00:00+05:30`;
}

function parseISTDateAndHour(isoStr?: string | null): { year: number; month: number; day: number; hour: number | null } | null {
  if (!isoStr) return null;
  const dateObj = new Date(isoStr);
  if (Number.isNaN(dateObj.getTime())) return null;

  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      hour12: false,
    }).formatToParts(dateObj);

    const getPart = (t: string) => parts.find((p) => p.type === t)?.value || '';
    const year = Number(getPart('year'));
    const month = Number(getPart('month'));
    const day = Number(getPart('day'));
    let hour = Number(getPart('hour'));
    if (hour === 24) hour = 0;

    if (!year || !month || !day) return null;
    return { year, month, day, hour: Number.isFinite(hour) ? hour : null };
  } catch {
    return null;
  }
}

function parseSlotTimeHour(slotStr?: string): number | null {
  if (!slotStr) return null;
  const match = slotStr.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
  if (!match) return null;
  let hour = Number(match[1]);
  const meridiem = match[3]?.toUpperCase();
  if (meridiem === 'PM' && hour < 12) hour += 12;
  if (meridiem === 'AM' && hour === 12) hour = 0;
  return hour >= 0 && hour <= 23 ? hour : null;
}

function formatHourLabel(hour: number, compact = false): string {
  const h = ((hour % 24) + 24) % 24;
  if (h === 0) return compact ? '12a' : '12 AM';
  if (h < 12) return compact ? `${h}a` : `${h} AM`;
  if (h === 12) return compact ? '12p' : '12 PM';
  return compact ? `${h - 12}p` : `${h - 12} PM`;
}

function isWhatsAppChannel(rawVisitType?: string | null, rawBookingChannel?: string | null): boolean {
  const combined = `${rawVisitType || ''} ${rawBookingChannel || ''}`.toLowerCase();
  return combined.includes('whatsapp') || combined.includes('online');
}

function classifyDiagnosis(notes?: string | null): string | null {
  const clean = (notes || '').trim().toLowerCase();
  if (!clean) return null;
  if (/(fever|cold|cough|uri|flu|throat|viral|asthma|respiratory|sinus|bronch)/.test(clean)) {
    return 'Viral / Respiratory';
  }
  if (/(diabetes|sugar|thyroid|hba1c|insulin|metformin|endocrine|glycem)/.test(clean)) {
    return 'Endocrine / Diabetes';
  }
  if (/(hypertension|bp|cardiac|heart|cholest|ecg|amlodipine|cardio)/.test(clean)) {
    return 'Cardiovascular';
  }
  if (/(gastric|acidity|pain|abdom|ulcer|diarrhea|reflux|gerd|stomach)/.test(clean)) {
    return 'Gastrointestinal';
  }
  return 'General Consultation';
}

const barValuesPlugin: Plugin<'bar'> = {
  id: 'barValues',
  afterDatasetsDraw(chart) {
    const { ctx, data } = chart;
    if ((data.labels?.length ?? 0) * data.datasets.length > 24) return;
    const isHorizontal = chart.options.indexAxis === 'y';
    ctx.save();
    ctx.fillStyle = '#475569';
    ctx.font = '600 10px Inter, system-ui, sans-serif';
    ctx.textAlign = isHorizontal ? 'left' : 'center';
    ctx.textBaseline = isHorizontal ? 'middle' : 'bottom';
    data.datasets.forEach((set, i) => {
      const meta = chart.getDatasetMeta(i);
      if (meta.hidden) return;
      meta.data.forEach((bar, j) => {
        const val = Number(set.data[j]);
        if (!Number.isFinite(val) || val === 0) return;
        const text = val.toLocaleString('en-IN', { maximumFractionDigits: 1 });
        ctx.fillText(text, bar.x + (isHorizontal ? 6 : 0), bar.y - (isHorizontal ? 0 : 4));
      });
    });
    ctx.restore();
  },
};

function ChartCanvas<T extends ChartType>({
  type,
  data,
  options,
  showValues = false,
}: {
  type: T;
  data: ChartConfiguration<T>['data'];
  options: ChartConfiguration<T>['options'];
  showValues?: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartRef = useRef<Chart<T> | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (chartRef.current) {
      chartRef.current.destroy();
      chartRef.current = null;
    }

    const plugins = showValues && type === 'bar' ? [barValuesPlugin as unknown as Plugin<T>] : [];
    chartRef.current = new Chart(canvas, {
      type,
      data,
      options,
      plugins,
    });

    return () => {
      if (chartRef.current) {
        chartRef.current.destroy();
        chartRef.current = null;
      }
    };
  }, [type, data, options, showValues]);

  return <canvas ref={canvasRef} />;
}

function buildSampleDataset(anchorYmd: string): {
  branches: SelectOption[];
  doctors: DoctorOption[];
  appointments: NormalizedAppointment[];
  sales: PharmacySaleEvent[];
  stock: PharmacyStockRow[];
  waLinks: WaLinkRecord[];
  leaves: LeaveRecord[];
} {
  const branches: SelectOption[] = [
    { id: 'sample-b1', name: 'Main Clinic Branch' },
    { id: 'sample-b2', name: 'City Center Annex' },
  ];
  const doctors: DoctorOption[] = [
    { id: 'sample-d1', name: 'Dr. Ananya Ramesh', dailyQuota: 28 },
    { id: 'sample-d2', name: 'Dr. Karthik Menon', dailyQuota: 22 },
  ];

  const leaves: LeaveRecord[] = [
    { dateKey: shiftDateYmd(anchorYmd, -3), doctorId: 'sample-d1', doctorName: 'Dr. Ananya Ramesh', type: 'Casual', upcoming: false },
    { dateKey: shiftDateYmd(anchorYmd, -14), doctorId: 'sample-d2', doctorName: 'Dr. Karthik Menon', type: 'Sick', upcoming: false },
    { dateKey: shiftDateYmd(anchorYmd, 7), doctorId: 'sample-d1', doctorName: 'Dr. Ananya Ramesh', type: 'Planned', upcoming: true },
  ];

  const months = getTrailingMonths(anchorYmd, 6);
  const distribution = [
    { walkin: 92, whatsapp: 38, duration: 14 },
    { walkin: 104, whatsapp: 52, duration: 13 },
    { walkin: 98, whatsapp: 64, duration: 14 },
    { walkin: 112, whatsapp: 79, duration: 12 },
    { walkin: 118, whatsapp: 94, duration: 13 },
    { walkin: 124, whatsapp: 116, duration: 12 },
  ];
  const hourWeights = [
    { hour: 9, weight: 8 },
    { hour: 10, weight: 14 },
    { hour: 11, weight: 18 },
    { hour: 12, weight: 11 },
    { hour: 13, weight: 4 },
    { hour: 14, weight: 7 },
    { hour: 15, weight: 10 },
    { hour: 16, weight: 13 },
    { hour: 17, weight: 16 },
    { hour: 18, weight: 12 },
    { hour: 19, weight: 6 },
  ];
  const totalWeight = hourWeights.reduce((acc, item) => acc + item.weight, 0);
  const pickHour = (idx: number) => {
    let cursor = idx % totalWeight;
    for (const hw of hourWeights) {
      if (cursor < hw.weight) return hw.hour;
      cursor -= hw.weight;
    }
    return 11;
  };

  const diagnoses = [
    'Viral / Respiratory',
    'Endocrine / Diabetes',
    'Cardiovascular',
    'Gastrointestinal',
    'General Consultation',
  ];
  const cancelReasons = ['Personal Schedule', 'Doctor Delayed', 'Recovered', 'Rescheduled', 'Other'];
  const meds = [
    { name: 'Paracetamol 650mg', price: 24, cost: 16, stockVal: 18400 },
    { name: 'Amoxicillin + Clav 625mg', price: 95, cost: 64, stockVal: 26800 },
    { name: 'Pantoprazole 40mg', price: 52, cost: 34, stockVal: 14200 },
    { name: 'Metformin 500mg', price: 38, cost: 25, stockVal: 19500 },
    { name: 'Cetirizine 10mg', price: 18, cost: 11, stockVal: 9600 },
  ];

  const appointments: NormalizedAppointment[] = [];
  const sales: PharmacySaleEvent[] = [];
  const waLinks: WaLinkRecord[] = [];
  const [, , dStr] = anchorYmd.split('-');
  const todayDay = Number(dStr) || 15;

  months.forEach((mInfo, mIdx) => {
    const cfg = distribution[mIdx] || distribution[distribution.length - 1];
    const totalInMonth = cfg.walkin + cfg.whatsapp;
    for (let i = 0; i < totalInMonth; i++) {
      const isWa = i >= cfg.walkin;
      const dayNum = mIdx === months.length - 1 ? Math.max(1, todayDay - (i % 14)) : (i % 27) + 1;
      const dateKey = `${mInfo.monthKey}-${String(dayNum).padStart(2, '0')}`;
      const branchId = i % 5 < 3 ? branches[0].id : branches[1].id;
      const doctorId = i % 2 === 0 ? doctors[0].id : doctors[1].id;
      const isCancelled = i % 19 === 4;
      const isNoShow = !isCancelled && i % 23 === 7;
      const isCompleted = !isCancelled && !isNoShow;

      appointments.push({
        id: `sample-${mInfo.monthKey}-${i}`,
        patientId: `sample-pt-${i % 140}`,
        patientName: `Sample Patient ${i + 1}`,
        phone: '',
        branchId,
        doctorId,
        status: isCancelled ? 'Cancelled' : isNoShow ? 'Waiting' : 'Completed',
        isCompleted,
        isCancelled,
        isNoShow,
        cancellationReason: isCancelled ? cancelReasons[i % cancelReasons.length] : null,
        channel: isWa ? 'whatsapp' : 'walkin',
        year: mInfo.year,
        month: mInfo.month,
        day: dayNum,
        monthKey: mInfo.monthKey,
        dateKey,
        hour: pickHour(i + mIdx * 3),
        durationMins: isCompleted ? cfg.duration + (i % 3 === 0 ? 2 : i % 3 === 1 ? -1 : 0) : null,
        durationSource: isCompleted ? 'measured' : null,
        diagnosis: isCompleted ? diagnoses[i % diagnoses.length] : null,
        isLate: isCompleted && i % 9 === 2,
        patientAge: 22 + (i % 45),
        patientGender: i % 2 === 0 ? 'Female' : 'Male',
        clinicalNotes: isCompleted ? `${diagnoses[i % diagnoses.length]} consultation completed.` : '',
        medications: isCompleted ? [`${meds[(i + mIdx) % meds.length].name} (${2 + (i % 4)})`] : [],
      });

      if (isWa) {
        waLinks.push({ dateKey, branchId, booked: i % 4 !== 0 });
      }

      if (isCompleted) {
        const med = meds[(i + mIdx) % meds.length];
        const qty = 2 + (i % 4);
        sales.push({
          dateKey,
          branchId,
          doctorId,
          molecule: med.name,
          qty,
          revenue: qty * med.price,
          cost: qty * med.cost,
        });
      }
    }
  });

  const stock: PharmacyStockRow[] = branches.flatMap((b, bi) =>
    meds.map((m) => ({
      branchId: b.id,
      molecule: m.name,
      unitsOnHand: bi === 0 ? 420 : 280,
      stockValue: Math.round(m.stockVal * (bi === 0 ? 1.15 : 0.85)),
    }))
  );

  return { branches, doctors, appointments, sales, stock, waLinks, leaves };
}

export function AnalyticsView({
  totalPatientsCount,
  queue,
  cancelledAppointments,
  searchQuery = '',
  locationId,
  clinicId,
  branchName,
}: AnalyticsViewProps) {
  const { config } = useClinic();
  const currencySymbol = getCurrencySymbol(config?.currency_symbol);
  const formatINR = (val: number) => formatCurrencyValue(val, currencySymbol);
  const cleanQuery = searchQuery.trim().toLowerCase();
  const [activeTab, setActiveTab] = useState<AnalyticsTab>('footfall');
  const [selectedPeriod, setSelectedPeriod] = useState<PeriodDays>(30);
  const [selectedBranchId, setSelectedBranchId] = useState<string>('');
  const [selectedDoctorId, setSelectedDoctorId] = useState<string>('');

  const [branches, setBranches] = useState<SelectOption[]>([]);
  const [doctors, setDoctors] = useState<DoctorOption[]>([]);
  const [dbAppointments, setDbAppointments] = useState<NormalizedAppointment[]>([]);
  const [dbSales, setDbSales] = useState<PharmacySaleEvent[]>([]);
  const [dbStock, setDbStock] = useState<PharmacyStockRow[]>([]);
  const [dbWaLinks, setDbWaLinks] = useState<WaLinkRecord[]>([]);
  const [dbLeaves, setDbLeaves] = useState<LeaveRecord[]>([]);
  const [rpcAvgDuration, setRpcAvgDuration] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [showSamplePreview, setShowSamplePreview] = useState<boolean>(false);
  const [doctorSummaryPage, setDoctorSummaryPage] = useState<number>(1);
  const [doctorDailyPage, setDoctorDailyPage] = useState<number>(1);
  const [doctorLeavesPage, setDoctorLeavesPage] = useState<number>(1);
  const [doctorQuotaPage, setDoctorQuotaPage] = useState<number>(1);
  const [overviewDateFilter, setOverviewDateFilter] = useState<string>('');
  const [overviewDoctorId, setOverviewDoctorId] = useState<string>('');
  const [patientSearch, setPatientSearch] = useState<string>('');
  const [patientFromDate, setPatientFromDate] = useState<string>('');
  const [patientToDate, setPatientToDate] = useState<string>('');
  const [patientRecordsPage, setPatientRecordsPage] = useState<number>(1);
  const [selectedPatientRecord, setSelectedPatientRecord] = useState<NormalizedAppointment | null>(null);
  const [modalRxByApptId, setModalRxByApptId] = useState<Map<string, string[]>>(new Map());
  const [isExportingExcel, setIsExportingExcel] = useState<boolean>(false);
  const [pharmacySubTab, setPharmacySubTab] = useState<'overview' | 'expiry' | 'movement' | 'purchases' | 'reorder'>('overview');
  const [deadStockPage, setDeadStockPage] = useState<number>(1);
  const [expiryPage, setExpiryPage] = useState<number>(1);
  const [supplierPage, setSupplierPage] = useState<number>(1);
  const [reorderPage, setReorderPage] = useState<number>(1);
  const [invMeds, setInvMeds] = useState<Record<string, unknown>[]>([]);
  const [invBatches, setInvBatches] = useState<Record<string, unknown>[]>([]);
  const [invMovements, setInvMovements] = useState<Record<string, unknown>[]>([]);
  const [invPurchases, setInvPurchases] = useState<Record<string, unknown>[]>([]);

  const resetDoctorPages = () => {
    setDoctorSummaryPage(1);
    setDoctorDailyPage(1);
    setDoctorLeavesPage(1);
    setDoctorQuotaPage(1);
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const html = document.documentElement;
    const body = document.body;
    const prevHtmlOverflow = html.style.overflow;
    const prevBodyOverflow = body.style.overflow;
    window.scrollTo(0, 0);
    html.style.overflow = 'hidden';
    body.style.overflow = 'hidden';
    return () => {
      html.style.overflow = prevHtmlOverflow;
      body.style.overflow = prevBodyOverflow;
    };
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined' && (window.scrollY > 0 || window.scrollX > 0)) {
      window.scrollTo(0, 0);
    }
  }, [activeTab]);

  const todayIST = useMemo(() => getTodayIST(), []);

  useEffect(() => {
    let isMounted = true;
    const startTime = Date.now();
    const sixMonthsStartIso = getSixMonthsStartIso(todayIST);

    const loadAllAnalyticsData = async () => {
      await Promise.resolve();
      if (!isMounted) return;
      setIsLoading(true);
      setFetchError(null);

      try {
        // 1. Primary: Single-call PostgreSQL RPC returning all 11 datasets in one round-trip
        const rpcData = await fetchFullAnalyticsDashboardDb({ clinicId, locationId });
        const hasSingleCallPayload = Boolean(rpcData && rpcData.success && Array.isArray(rpcData.appointments));

        let branchRows: any[] = [];
        let docRows: any[] = [];
        let apptRows: any[] = [];
        let apptErrorMsg: string | null = null;
        let logRows: any[] = [];
        let waRows: any[] = [];
        let invRows: any[] = [];
        let medRows: any[] = [];
        let batchRows: any[] = [];
        let rxRows: any[] = [];
        let movRows: any[] = [];
        let purchaseRows: Record<string, unknown>[] = [];
        let patientRows: Record<string, unknown>[] = [];

        if (hasSingleCallPayload) {
          branchRows = Array.isArray(rpcData.branches) ? rpcData.branches : [];
          docRows = Array.isArray(rpcData.doctors) ? rpcData.doctors : [];
          apptRows = Array.isArray(rpcData.appointments) ? rpcData.appointments : [];
          logRows = Array.isArray(rpcData.appointment_logs) ? rpcData.appointment_logs : [];
          waRows = Array.isArray(rpcData.whatsapp_requests) ? rpcData.whatsapp_requests : [];
          invRows = Array.isArray(rpcData.inventory) ? rpcData.inventory : [];
          medRows = Array.isArray(rpcData.medicines) ? rpcData.medicines : [];
          batchRows = Array.isArray(rpcData.medicine_batches) ? rpcData.medicine_batches : [];
          rxRows = Array.isArray(rpcData.prescribed_medications) ? rpcData.prescribed_medications : [];
          movRows = Array.isArray(rpcData.stock_movements) ? rpcData.stock_movements : [];
          patientRows = Array.isArray(rpcData.patients) ? rpcData.patients : [];
        } else {
          // 2. Fallback: Direct table queries if single-call RPC is not yet deployed
          let locQuery = supabase
            .from('clinic_locations')
            .select('id, branch_name, clinic_id, is_active')
            .neq('is_active', false);
          if (clinicId) {
            locQuery = locQuery.eq('clinic_id', clinicId);
          } else if (locationId) {
            locQuery = locQuery.eq('id', locationId);
          }

          let docQuery = supabase
            .from('doctors')
            .select('id, full_name, daily_quota, clinic_id, location_id')
            .neq('is_deleted', true);
          if (clinicId) {
            docQuery = docQuery.eq('clinic_id', clinicId);
          } else if (locationId) {
            docQuery = docQuery.eq('location_id', locationId);
          }

          let apptQuery = supabase
            .from('appointments')
            .select('*')
            .gte('scheduled_time', sixMonthsStartIso)
            .order('scheduled_time', { ascending: true })
            .limit(5000);
          if (clinicId) {
            apptQuery = apptQuery.eq('clinic_id', clinicId);
          } else if (locationId) {
            apptQuery = apptQuery.eq('location_id', locationId);
          }

          let waQuery = supabase
            .from('whatsapp_requests')
            .select('*')
            .gte('created_at', sixMonthsStartIso)
            .limit(3000);
          if (locationId) {
            waQuery = waQuery.eq('location_id', locationId);
          }

          const [
            locRes,
            docRes,
            apptRes,
            rxRes,
            invRes,
            medRes,
            batchRes,
            movRes,
            logsRes,
            waRes,
            purchaseRes,
          ] = await Promise.allSettled([
            locQuery,
            docQuery,
            apptQuery,
            supabase.from('prescribed_medications').select('*').limit(5000),
            supabase.from('inventory').select('*').limit(2000),
            supabase.from('medicines').select('*').limit(2000),
            supabase.from('medicine_batches').select('*').limit(3000),
            supabase
              .from('stock_movements')
              .select('*')
              .gte('date', sixMonthsStartIso)
              .limit(5000),
            supabase.from('appointment_logs').select('appointment_id, reason, action, logged_at').limit(3000),
            waQuery,
            supabase
              .from('purchase_records')
              .select('*')
              .gte('purchase_date', sixMonthsStartIso.slice(0, 10))
              .limit(3000),
          ]);

          if (locRes.status === 'fulfilled' && !locRes.value.error && Array.isArray(locRes.value.data)) {
            branchRows = locRes.value.data;
          }
          if (docRes.status === 'fulfilled' && !docRes.value.error && Array.isArray(docRes.value.data)) {
            docRows = docRes.value.data;
          }
          if (apptRes.status === 'fulfilled') {
            if (apptRes.value.error) {
              apptErrorMsg = apptRes.value.error.message;
            } else if (Array.isArray(apptRes.value.data)) {
              apptRows = apptRes.value.data;
            }
          }
          if (logsRes.status === 'fulfilled' && !logsRes.value.error && Array.isArray(logsRes.value.data)) {
            logRows = logsRes.value.data;
          }
          if (waRes.status === 'fulfilled' && !waRes.value.error && Array.isArray(waRes.value.data)) {
            waRows = waRes.value.data;
          }
          if (invRes.status === 'fulfilled' && !invRes.value.error && Array.isArray(invRes.value.data)) {
            invRows = invRes.value.data;
          }
          if (medRes.status === 'fulfilled' && !medRes.value.error && Array.isArray(medRes.value.data)) {
            medRows = medRes.value.data;
          }
          if (batchRes.status === 'fulfilled' && !batchRes.value.error && Array.isArray(batchRes.value.data)) {
            batchRows = batchRes.value.data;
          }
          if (rxRes.status === 'fulfilled' && !rxRes.value.error && Array.isArray(rxRes.value.data)) {
            rxRows = rxRes.value.data;
          }
          if (movRes.status === 'fulfilled' && !movRes.value.error && Array.isArray(movRes.value.data)) {
            movRows = movRes.value.data;
          }
          if (purchaseRes.status === 'fulfilled' && !purchaseRes.value.error && Array.isArray(purchaseRes.value.data)) {
            purchaseRows = purchaseRes.value.data;
          }
        }

        if (!isMounted) return;

        if (hasSingleCallPayload) {
          const [pRes, mFullRes, bFullRes, sFullRes, rxFullRes] = await Promise.allSettled([
            supabase.from('purchase_records').select('*').gte('purchase_date', sixMonthsStartIso.slice(0, 10)).limit(3000),
            supabase.from('medicines').select('*').limit(2000),
            supabase.from('medicine_batches').select('*').limit(3000),
            supabase.from('stock_movements').select('*').gte('date', sixMonthsStartIso).limit(5000),
            supabase.from('prescribed_medications').select('*').limit(5000),
          ]);
          if (pRes.status === 'fulfilled' && !pRes.value.error && Array.isArray(pRes.value.data)) {
            purchaseRows = pRes.value.data;
          }
          if (mFullRes.status === 'fulfilled' && !mFullRes.value.error && Array.isArray(mFullRes.value.data) && mFullRes.value.data.length > 0) {
            medRows = mFullRes.value.data;
          }
          if (bFullRes.status === 'fulfilled' && !bFullRes.value.error && Array.isArray(bFullRes.value.data) && bFullRes.value.data.length > 0) {
            batchRows = bFullRes.value.data;
          }
          if (sFullRes.status === 'fulfilled' && !sFullRes.value.error && Array.isArray(sFullRes.value.data) && sFullRes.value.data.length > 0) {
            movRows = sFullRes.value.data;
          }
          if (rxFullRes.status === 'fulfilled' && !rxFullRes.value.error && Array.isArray(rxFullRes.value.data) && rxFullRes.value.data.length > 0) {
            rxRows = rxFullRes.value.data;
          }
        }
        if (!isMounted) return;

        setInvMeds(medRows);
        setInvBatches(batchRows);
        setInvMovements(movRows);
        setInvPurchases(purchaseRows);

        if (patientRows.length === 0 && apptRows.length > 0) {
          const patientRes = await supabase
            .from('patients')
            .select('id, full_name, phone_number, age, gender')
            .limit(5000);
          if (!patientRes.error && Array.isArray(patientRes.data)) {
            patientRows = patientRes.data;
          }
        }
        if (!isMounted) return;

        const patientById = new Map<string, { fullName: string; phone: string; age: number | null; gender: string }>();
        for (const p of patientRows) {
          if (!p?.id) continue;
          patientById.set(String(p.id), {
            fullName: String(p.full_name || '').trim(),
            phone: String(p.phone_number || p.phone || '').trim(),
            age: typeof p.age === 'number' ? p.age : p.age ? Number(p.age) || null : null,
            gender: String(p.gender || '').trim(),
          });
        }

        const invMedLookup = new Map<string, string>();
        for (const inv of invRows) {
          if (inv?.id) invMedLookup.set(String(inv.id), String(inv.brand_name || inv.generic_name || 'Medicine'));
        }
        for (const m of medRows) {
          if (m?.id) invMedLookup.set(String(m.id), String(m.brand_name || m.generic_name || 'Medicine'));
        }

        const rxMedsByApptId = new Map<string, string[]>();
        for (const rx of rxRows) {
          if (!rx?.appointment_id) continue;
          const aId = String(rx.appointment_id);
          const fallbackName =
            (rx.inventory_id && invMedLookup.get(String(rx.inventory_id))) ||
            (rx.medicine_id && invMedLookup.get(String(rx.medicine_id))) ||
            'Prescribed Medicine';
          const medLabel = String(rx.medicine_name || fallbackName).trim();
          const qty = Number(rx.dispensed_quantity) || 0;
          const instr = [rx.dosage, rx.frequency, rx.duration, rx.instructions]
            .map((v) => String(v || '').trim())
            .filter(Boolean)
            .join(' • ');
          const qtyPart = qty > 0 ? ` ×${qty}` : '';
          const instrPart = instr ? ` (${instr})` : '';
          const entry = `${medLabel}${qtyPart}${instrPart}`;
          const list = rxMedsByApptId.get(aId) || [];
          list.push(entry);
          rxMedsByApptId.set(aId, list);
        }

        if (branchRows.length > 0) {
          setBranches(
            branchRows.map((b: Record<string, unknown>) => ({
              id: String(b.id),
              name: String(b.branch_name || 'Main Branch'),
            }))
          );
        } else if (locationId) {
          setBranches([{ id: locationId, name: branchName || 'Current Branch' }]);
        }

        const docList: DoctorOption[] = [];
        const docNameMap = new Map<string, string>();
        for (const d of docRows) {
          const id = String(d.id);
          const name = String(d.full_name || 'Doctor');
          const quota = typeof d.daily_quota === 'number' && d.daily_quota > 0 ? d.daily_quota : 30;
          docList.push({ id, name, dailyQuota: quota });
          docNameMap.set(id, name);
        }
        setDoctors(docList);

        if (rpcData && typeof rpcData.avg_consultation_duration_mins === 'number' && rpcData.avg_consultation_duration_mins > 0) {
          setRpcAvgDuration(Math.round(rpcData.avg_consultation_duration_mins));
        } else {
          setRpcAvgDuration(null);
        }

        const lateApptIds = new Set<string>();
        const leaveEvents: LeaveRecord[] = [];
        const seenLeaveKeys = new Set<string>();

        for (const log of logRows) {
          const reasonStr = String(log.reason || '').toLowerCase();
          if (reasonStr.includes('late') && log.appointment_id) {
            lateApptIds.add(String(log.appointment_id));
          }
        }

        const normalizedAppts: NormalizedAppointment[] = [];
        const apptMetaById = new Map<string, NormalizedAppointment>();

        if (apptErrorMsg) {
          setFetchError(apptErrorMsg);
        } else {
          for (const row of apptRows) {
              const status = String(row.status || 'Waiting');
              const lowerStatus = status.toLowerCase();
              const ist = parseISTDateAndHour(row.scheduled_time || row.created_at);
              if (!ist) continue;

              const dateKey = `${formatMonthKey(ist.year, ist.month)}-${String(ist.day).padStart(2, '0')}`;
              const isCancelled = lowerStatus === 'cancelled' || lowerStatus === 'reallocated';
              const isCompleted = lowerStatus === 'completed';
              const isPastWaiting = (lowerStatus === 'waiting' || lowerStatus === 'confirmed') && dateKey < todayIST;
              const isNoShow = lowerStatus === 'no_show' || lowerStatus === 'no show' || isPastWaiting;

              let durationMins: number | null = null;
              let durationSource: 'measured' | 'recorded' | null = null;
              const effectiveEnd = row.completed_at || (isCompleted ? row.updated_at : null);
              if (row.started_at && effectiveEnd) {
                const startMs = new Date(row.started_at).getTime();
                const endMs = new Date(effectiveEnd).getTime();
                if (!Number.isNaN(startMs) && !Number.isNaN(endMs) && endMs > startMs) {
                  const rawDiff = Math.round((endMs - startMs) / 60000);
                  if (rawDiff <= 180) {
                    durationMins = Math.max(1, rawDiff);
                    durationSource = 'measured';
                  }
                }
              }
              if (durationMins === null && isCompleted && typeof row.consultation_duration_mins === 'number' && row.consultation_duration_mins > 0) {
                durationMins = row.consultation_duration_mins;
                durationSource = 'recorded';
              }

              const apptId = String(row.id);
              const cancelReason = isCancelled
                ? String(row.cancellation_reason || 'Unspecified Reason').trim()
                : null;
              const pId = String(row.patient_id || '');
              const pInfo = pId ? patientById.get(pId) : undefined;
              const rawPatientName = String(row.patient_name || row.full_name || pInfo?.fullName || '').trim();
              const rawPhone = String(row.phone_number || row.phone || pInfo?.phone || '').trim();
              const rawNotes = String(row.clinical_notes || '').trim();

              const apptObj: NormalizedAppointment = {
                id: apptId,
                patientId: pId,
                patientName: rawPatientName,
                phone: rawPhone,
                branchId: String(row.location_id || locationId || ''),
                doctorId: String(row.doctor_id || ''),
                status,
                isCompleted,
                isCancelled,
                isNoShow,
                cancellationReason: cancelReason,
                channel: isWhatsAppChannel(row.visit_type, row.booking_channel) ? 'whatsapp' : 'walkin',
                year: ist.year,
                month: ist.month,
                day: ist.day,
                monthKey: formatMonthKey(ist.year, ist.month),
                dateKey,
                hour: ist.hour,
                durationMins,
                durationSource,
                diagnosis: isCompleted ? classifyDiagnosis(row.clinical_notes) : null,
                isLate: lateApptIds.has(apptId),
                patientAge: pInfo?.age ?? null,
                patientGender: pInfo?.gender || '',
                clinicalNotes: rawNotes,
                medications: rxMedsByApptId.get(apptId) || [],
                scheduledTimeIso: String(row.scheduled_time || row.created_at || ''),
                nextVisitDate: row.next_visit_date ? String(row.next_visit_date).slice(0, 10) : null,
              };
              normalizedAppts.push(apptObj);
              apptMetaById.set(apptId, apptObj);
            }
        }
        setDbAppointments(normalizedAppts);

        for (const log of logRows) {
          const actionStr = String(log.action || '').toLowerCase();
          const reasonStr = String(log.reason || '').toLowerCase();
          if (reasonStr.includes('leave') || actionStr.includes('reassigned')) {
            const linked = log.appointment_id ? apptMetaById.get(String(log.appointment_id)) : undefined;
            const ist = parseISTDateAndHour(log.logged_at);
            const dKey = linked?.dateKey || (ist ? `${formatMonthKey(ist.year, ist.month)}-${String(ist.day).padStart(2, '0')}` : '');
            const docId = linked?.doctorId || '';
            if (dKey && docId && docNameMap.has(docId)) {
              const key = `${docId}-${dKey}`;
              if (!seenLeaveKeys.has(key)) {
                seenLeaveKeys.add(key);
                leaveEvents.push({
                  dateKey: dKey,
                  doctorId: docId,
                  doctorName: docNameMap.get(docId) || 'Doctor',
                  type: 'Reallocated / Leave',
                  upcoming: dKey > todayIST,
                });
              }
            }
          }
        }
        setDbLeaves(leaveEvents);

        const waRecords: WaLinkRecord[] = [];
        for (const wr of waRows) {
          const ist = parseISTDateAndHour(wr.created_at);
          const dKey = ist
            ? `${formatMonthKey(ist.year, ist.month)}-${String(ist.day).padStart(2, '0')}`
            : String(wr.preferred_date || todayIST);
          const st = String(wr.status || '').toLowerCase();
          const booked = st === 'confirmed' || st === 'completed' || st === 'booked';
          waRecords.push({
            dateKey: dKey,
            branchId: String(wr.location_id || ''),
            booked,
          });
        }
        setDbWaLinks(waRecords);

        const invPriceById = new Map<string, { name: string; sell: number | null; cost: number | null }>();
        const stockRows: PharmacyStockRow[] = [];

        for (const inv of invRows) {
          if (clinicId && inv.clinic_id && String(inv.clinic_id) !== clinicId) continue;
          const label = String(inv.brand_name || inv.generic_name || 'Medicine');
          const qty = Number(inv.stock_quantity) || 0;
          const sell = typeof inv.unit_price === 'number' && inv.unit_price > 0 ? inv.unit_price : null;
          const cost = typeof inv.purchase_price === 'number' && inv.purchase_price > 0 ? inv.purchase_price : sell;
          invPriceById.set(String(inv.id), { name: label, sell, cost });
          stockRows.push({
            branchId: String(inv.location_id || ''),
            molecule: label,
            unitsOnHand: qty,
            stockValue: cost !== null ? qty * cost : null,
          });
        }

        const medNameById = new Map<string, string>();
        for (const m of medRows) {
          if (clinicId && m.clinic_id && String(m.clinic_id) !== clinicId) continue;
          medNameById.set(String(m.id), String(m.brand_name || m.generic_name || 'Medicine'));
        }

        const batchPriceById = new Map<string, { sell: number | null; cost: number | null }>();
        for (const b of batchRows) {
          if (clinicId && b.clinic_id && String(b.clinic_id) !== clinicId) continue;
          const sell = typeof b.selling_price === 'number' && b.selling_price > 0 ? b.selling_price : null;
          const cost = typeof b.purchase_price === 'number' && b.purchase_price > 0 ? b.purchase_price : null;
          batchPriceById.set(String(b.id), { sell, cost });

          const qty = Number(b.available_quantity) || 0;
          const medName = medNameById.get(String(b.medicine_id));
          if (medName && qty >= 0) {
            stockRows.push({
              branchId: String(b.location_id || ''),
              molecule: medName,
              unitsOnHand: qty,
              stockValue: cost !== null ? qty * cost : null,
            });
          }
        }
        setDbStock(stockRows);

        const salesList: PharmacySaleEvent[] = [];
        for (const rx of rxRows) {
          const qty = Number(rx.dispensed_quantity) || 0;
          if (qty <= 0) continue;
          const linkedAppt = rx.appointment_id ? apptMetaById.get(String(rx.appointment_id)) : undefined;
          const ist = linkedAppt ? null : parseISTDateAndHour(rx.created_at);
          const dateKey = linkedAppt
            ? linkedAppt.dateKey
            : ist
            ? `${formatMonthKey(ist.year, ist.month)}-${String(ist.day).padStart(2, '0')}`
            : todayIST;

          const invInfo = rx.inventory_id ? invPriceById.get(String(rx.inventory_id)) : undefined;
          const molecule = String(rx.medicine_name || invInfo?.name || 'Prescribed Medicine').trim();

          salesList.push({
            dateKey,
            branchId: linkedAppt?.branchId || '',
            doctorId: linkedAppt?.doctorId || '',
            molecule,
            qty,
            revenue: invInfo?.sell ? qty * invInfo.sell : null,
            cost: invInfo?.cost ? qty * invInfo.cost : null,
          });
        }

        if (salesList.length === 0) {
          for (const mv of movRows) {
            if (String(mv.movement_type || '').toLowerCase() !== 'dispensing') continue;
            const qty = Math.abs(Number(mv.quantity) || 0);
            if (qty <= 0) continue;
            const ist = parseISTDateAndHour(mv.date);
            if (!ist) continue;
            const dateKey = `${formatMonthKey(ist.year, ist.month)}-${String(ist.day).padStart(2, '0')}`;
            const molecule = medNameById.get(String(mv.medicine_id)) || 'Dispensed Medicine';
            const bPrice = mv.batch_id ? batchPriceById.get(String(mv.batch_id)) : undefined;

            salesList.push({
              dateKey,
              branchId: '',
              doctorId: '',
              molecule,
              qty,
              revenue: bPrice?.sell ? qty * bPrice.sell : null,
              cost: bPrice?.cost ? qty * bPrice.cost : null,
            });
          }
        }
        setDbSales(salesList);
      } catch (err: unknown) {
        if (isMounted) {
          setFetchError(err instanceof Error ? err.message : 'Unable to load clinic analytics');
        }
      } finally {
        const elapsed = Date.now() - startTime;
        if (elapsed < 350) {
          await new Promise((r) => setTimeout(r, 350 - elapsed));
        }
        if (isMounted) setIsLoading(false);
      }
    };

    void loadAllAnalyticsData();

    return () => {
      isMounted = false;
    };
  }, [clinicId, locationId, branchName, todayIST]);

  const realAppointments = useMemo(() => {
    const byId = new Map<string, NormalizedAppointment>();
    for (const row of dbAppointments) {
      byId.set(row.id, row);
    }

    const [tY, tM, tD] = todayIST.split('-').map(Number);

    const mergeQueueItem = (qItem: Patient) => {
      const lowerStatus = (qItem.status || '').toLowerCase();
      const isCancelled = lowerStatus === 'cancelled' || lowerStatus === 'reallocated';
      const isCompleted = lowerStatus === 'completed';

      const existing = byId.get(qItem.id);
      if (existing) {
        byId.set(qItem.id, {
          ...existing,
          patientId: qItem.patientDbId || existing.patientId,
          patientName: qItem.name || existing.patientName,
          phone: qItem.phone || existing.phone,
          status: qItem.status || existing.status,
          isCancelled,
          isCompleted,
          cancellationReason: isCancelled
            ? qItem.cancellationReason || existing.cancellationReason || 'Unspecified Reason'
            : null,
          branchId: qItem.locationId || existing.branchId,
          doctorId: qItem.doctorId || existing.doctorId,
        });
        return;
      }

      const dateStr = qItem.appointmentDate || todayIST;
      const [yPart, mPart, dPart] = dateStr.split('-').map(Number);
      const y = yPart || tY;
      const m = mPart || tM;
      const d = dPart || tD;
      const dateKey = `${formatMonthKey(y, m)}-${String(d).padStart(2, '0')}`;
      const hr = parseSlotTimeHour(qItem.time);

      byId.set(qItem.id, {
        id: qItem.id,
        patientId: qItem.patientDbId || '',
        patientName: qItem.name || '',
        phone: qItem.phone || '',
        branchId: qItem.locationId || locationId || '',
        doctorId: qItem.doctorId || '',
        status: qItem.status || 'Waiting',
        isCancelled,
        isCompleted,
        isNoShow: !isCancelled && !isCompleted && dateKey < todayIST,
        cancellationReason: isCancelled ? qItem.cancellationReason || 'Unspecified Reason' : null,
        channel: isWhatsAppChannel(qItem.visitType, null) ? 'whatsapp' : 'walkin',
        year: y,
        month: m,
        day: d,
        monthKey: formatMonthKey(y, m),
        dateKey,
        hour: hr,
        durationMins: null,
        durationSource: null,
        diagnosis: isCompleted ? classifyDiagnosis(qItem.notes) : null,
        isLate: false,
      });
    };

    for (const qItem of queue || []) mergeQueueItem(qItem);
    for (const cItem of cancelledAppointments || []) mergeQueueItem(cItem);

    return Array.from(byId.values());
  }, [dbAppointments, queue, cancelledAppointments, todayIST, locationId]);

  const samplePack = useMemo(() => buildSampleDataset(todayIST), [todayIST]);
  const isSampleMode = showSamplePreview && realAppointments.length === 0;

  const activeBranches = useMemo(
    () => (isSampleMode ? samplePack.branches : branches),
    [isSampleMode, samplePack.branches, branches]
  );

  const activeDoctors = useMemo(
    () => (isSampleMode ? samplePack.doctors : doctors),
    [isSampleMode, samplePack.doctors, doctors]
  );

  const allScopedWithCancelled = useMemo(() => {
    const source = isSampleMode ? samplePack.appointments : realAppointments;
    return source.filter((item) => {
      if (selectedDoctorId && item.doctorId !== selectedDoctorId) return false;
      if (cleanQuery) {
        const channelLabel = item.channel === 'whatsapp' ? 'whatsapp online' : 'walk-in walkin';
        const monthLabel = `${MONTH_SHORT[item.month - 1] || ''} ${item.year}`.toLowerCase();
        const diagLabel = (item.diagnosis || '').toLowerCase();
        const cancelLabel = (item.cancellationReason || '').toLowerCase();
        const match =
          item.patientName.toLowerCase().includes(cleanQuery) ||
          item.phone.toLowerCase().includes(cleanQuery) ||
          channelLabel.includes(cleanQuery) ||
          monthLabel.includes(cleanQuery) ||
          diagLabel.includes(cleanQuery) ||
          cancelLabel.includes(cleanQuery);
        if (!match) return false;
      }
      return true;
    });
  }, [isSampleMode, samplePack.appointments, realAppointments, selectedDoctorId, cleanQuery]);

  const activeFootfallOnly = useMemo(
    () => allScopedWithCancelled.filter((a) => !a.isCancelled),
    [allScopedWithCancelled]
  );

  const firstVisitByPatient = useMemo(() => {
    const firstDateMap = new Map<string, string>();
    for (const a of activeFootfallOnly) {
      if (!a.patientId) continue;
      const existing = firstDateMap.get(a.patientId);
      if (!existing || a.dateKey < existing) {
        firstDateMap.set(a.patientId, a.dateKey);
      }
    }
    return firstDateMap;
  }, [activeFootfallOnly]);

  const periodFilteredAllBranches = useMemo(() => {
    return activeFootfallOnly.filter((a) => {
      const diff = ageInDays(todayIST, a.dateKey);
      return diff >= 0 && diff < selectedPeriod;
    });
  }, [activeFootfallOnly, todayIST, selectedPeriod]);

  const periodFilteredAppointments = useMemo(() => {
    if (!selectedBranchId) return periodFilteredAllBranches;
    return periodFilteredAllBranches.filter((a) => a.branchId === selectedBranchId);
  }, [periodFilteredAllBranches, selectedBranchId]);

  const periodAllWithCancelled = useMemo(() => {
    return allScopedWithCancelled.filter((a) => {
      const diff = ageInDays(todayIST, a.dateKey);
      if (diff < 0 || diff >= selectedPeriod) return false;
      if (selectedBranchId && a.branchId !== selectedBranchId) return false;
      return true;
    });
  }, [allScopedWithCancelled, todayIST, selectedPeriod, selectedBranchId]);

  const trailingSixMonths = useMemo(() => getTrailingMonths(todayIST, 6), [todayIST]);

  const monthlyBuckets: MonthlyBucket[] = useMemo(() => {
    const countsByMonth = new Map<string, { walkin: number; whatsapp: number }>();
    for (const m of trailingSixMonths) {
      countsByMonth.set(m.monthKey, { walkin: 0, whatsapp: 0 });
    }

    const branchFiltered = selectedBranchId
      ? activeFootfallOnly.filter((a) => a.branchId === selectedBranchId)
      : activeFootfallOnly;

    for (const appt of branchFiltered) {
      const bucket = countsByMonth.get(appt.monthKey);
      if (!bucket) continue;
      if (appt.channel === 'whatsapp') bucket.whatsapp += 1;
      else bucket.walkin += 1;
    }

    const result: MonthlyBucket[] = [];
    for (let i = 0; i < trailingSixMonths.length; i++) {
      const m = trailingSixMonths[i];
      const counts = countsByMonth.get(m.monthKey) || { walkin: 0, whatsapp: 0 };
      const total = counts.walkin + counts.whatsapp;
      const whatsappSharePct = total > 0 ? Number(((counts.whatsapp / total) * 100).toFixed(1)) : 0;

      let momGrowthPct: number | null = null;
      if (i > 0) {
        const prevTotal = result[i - 1].total;
        if (prevTotal > 0) {
          momGrowthPct = Number((((total - prevTotal) / prevTotal) * 100).toFixed(1));
        }
      }

      result.push({
        monthKey: m.monthKey,
        shortLabel: m.shortLabel,
        fullLabel: m.fullLabel,
        walkin: counts.walkin,
        whatsapp: counts.whatsapp,
        total,
        whatsappSharePct,
        momGrowthPct,
      });
    }
    return result;
  }, [activeFootfallOnly, trailingSixMonths, selectedBranchId]);

  const branchComparisonRows = useMemo(() => {
    return activeBranches.map((branch) => {
      const rows = periodFilteredAllBranches.filter((a) => a.branchId === branch.id);
      const total = rows.length;
      const wa = rows.filter((a) => a.channel === 'whatsapp').length;
      const durations = rows
        .map((a) => a.durationMins)
        .filter((d): d is number => typeof d === 'number' && d > 0);
      const avgMins =
        durations.length > 0
          ? Number((durations.reduce((s, d) => s + d, 0) / durations.length).toFixed(1))
          : null;
      const share = total > 0 ? Number(((wa / total) * 100).toFixed(1)) : 0;
      return {
        id: branch.id,
        name: branch.name,
        total,
        avgMins,
        whatsappShare: share,
      };
    });
  }, [activeBranches, periodFilteredAllBranches]);

  const kpiMetrics = useMemo(() => {
    let totalPatients = periodFilteredAppointments.length;
    let walkinCount = 0;
    let whatsappCount = 0;
    let newPatientVisits = 0;
    let hasPatientIds = false;
    const measuredDurations: number[] = [];
    const recordedDurations: number[] = [];

    for (const appt of periodFilteredAppointments) {
      if (appt.channel === 'whatsapp') whatsappCount += 1;
      else walkinCount += 1;

      if (appt.patientId) {
        hasPatientIds = true;
        if (firstVisitByPatient.get(appt.patientId) === appt.dateKey) {
          newPatientVisits += 1;
        }
      }

      if (appt.durationMins !== null) {
        if (appt.durationSource === 'measured') measuredDurations.push(appt.durationMins);
        else recordedDurations.push(appt.durationMins);
      }
    }

    if (!isSampleMode && !cleanQuery && !selectedBranchId && !selectedDoctorId && totalPatients === 0 && totalPatientsCount > 0) {
      totalPatients = totalPatientsCount;
    }

    const whatsappSharePct =
      walkinCount + whatsappCount > 0
        ? Number(((whatsappCount / (walkinCount + whatsappCount)) * 100).toFixed(1))
        : 0;

    let avgDurationMins: number | null = null;
    let durationLabel = 'Duration data unavailable';
    if (measuredDurations.length > 0) {
      avgDurationMins = Number(
        (measuredDurations.reduce((a, b) => a + b, 0) / measuredDurations.length).toFixed(1)
      );
      durationLabel = `Measured across ${measuredDurations.length} completed visits`;
    } else if (recordedDurations.length > 0) {
      avgDurationMins = Number(
        (recordedDurations.reduce((a, b) => a + b, 0) / recordedDurations.length).toFixed(1)
      );
      durationLabel = `Recorded slot avg (${recordedDurations.length} completed)`;
    } else if (rpcAvgDuration && !isSampleMode && !selectedBranchId && !selectedDoctorId) {
      avgDurationMins = rpcAvgDuration;
      durationLabel = 'Clinic consultation average';
    } else if (isSampleMode) {
      avgDurationMins = 13.0;
      durationLabel = 'Sample consultation average';
    }

    const latestMonth = monthlyBuckets[monthlyBuckets.length - 1];
    const latestMomGrowth = latestMonth ? latestMonth.momGrowthPct : null;

    return {
      totalPatients,
      walkinCount,
      whatsappCount,
      whatsappSharePct,
      newPatientVisits: hasPatientIds ? newPatientVisits : null,
      avgDurationMins,
      durationLabel,
      latestMomGrowth,
    };
  }, [
    periodFilteredAppointments,
    firstVisitByPatient,
    isSampleMode,
    cleanQuery,
    selectedBranchId,
    selectedDoctorId,
    totalPatientsCount,
    rpcAvgDuration,
    monthlyBuckets,
  ]);

  const hourlyData: { buckets: HourlyBucket[]; peakHours: HourlyBucket[]; maxHourTotal: number } = useMemo(() => {
    const hourMap = new Map<number, { walkin: number; whatsapp: number }>();
    let minHour = 9;
    let maxHour = 19;

    for (const appt of periodFilteredAppointments) {
      if (appt.hour === null) continue;
      if (appt.hour < minHour) minHour = appt.hour;
      if (appt.hour > maxHour) maxHour = appt.hour;
      const curr = hourMap.get(appt.hour) || { walkin: 0, whatsapp: 0 };
      if (appt.channel === 'whatsapp') curr.whatsapp += 1;
      else curr.walkin += 1;
      hourMap.set(appt.hour, curr);
    }

    minHour = Math.max(6, minHour);
    maxHour = Math.min(22, maxHour);

    const buckets: HourlyBucket[] = [];
    let maxTotal = 0;
    for (let h = minHour; h <= maxHour; h++) {
      const entry = hourMap.get(h) || { walkin: 0, whatsapp: 0 };
      const total = entry.walkin + entry.whatsapp;
      if (total > maxTotal) maxTotal = total;
      buckets.push({
        hour: h,
        label: formatHourLabel(h, false),
        shortLabel: formatHourLabel(h, true),
        walkin: entry.walkin,
        whatsapp: entry.whatsapp,
        total,
      });
    }

    const peakHours = maxTotal > 0 ? buckets.filter((b) => b.total === maxTotal) : [];
    return { buckets, peakHours, maxHourTotal: maxTotal };
  }, [periodFilteredAppointments]);

  const clinicalAndPharmacy = useMemo(() => {
    const diagCounts = new Map<string, number>();
    for (const appt of periodFilteredAppointments) {
      if (!appt.diagnosis) continue;
      diagCounts.set(appt.diagnosis, (diagCounts.get(appt.diagnosis) || 0) + 1);
    }
    const sortedDiag = Array.from(diagCounts.entries())
      .filter(([, cnt]) => cnt > 0)
      .sort((a, b) => b[1] - a[1]);
    const topDiag = sortedDiag.slice(0, 4).map(([label, count]) => ({ label, count }));
    const restCount = sortedDiag.slice(4).reduce((s, [, cnt]) => s + cnt, 0);
    const caseMix = restCount > 0 ? [...topDiag, { label: 'Other', count: restCount }] : topDiag;

    const salesSource = isSampleMode ? samplePack.sales : dbSales;
    const filteredSales = salesSource.filter((s) => {
      const diff = ageInDays(todayIST, s.dateKey);
      if (diff < 0 || diff >= selectedPeriod) return false;
      if (selectedBranchId && s.branchId && s.branchId !== selectedBranchId) return false;
      if (selectedDoctorId && s.doctorId && s.doctorId !== selectedDoctorId) return false;
      if (cleanQuery && !s.molecule.toLowerCase().includes(cleanQuery)) return false;
      return true;
    });

    const stockSource = isSampleMode ? samplePack.stock : dbStock;
    const filteredStock = stockSource.filter((st) => {
      if (selectedBranchId && st.branchId && st.branchId !== selectedBranchId) return false;
      if (cleanQuery && !st.molecule.toLowerCase().includes(cleanQuery)) return false;
      return true;
    });

    const moleculeMap = new Map<
      string,
      { name: string; unitsSold: number; revenue: number; hasRevenue: boolean; cost: number; stockValue: number; hasStockValue: boolean }
    >();

    let totalRevenue = 0;
    let hasAnyRevenue = false;
    let totalCost = 0;
    let hasAnyCost = false;

    for (const s of filteredSales) {
      const curr = moleculeMap.get(s.molecule) || {
        name: s.molecule,
        unitsSold: 0,
        revenue: 0,
        hasRevenue: false,
        cost: 0,
        stockValue: 0,
        hasStockValue: false,
      };
      curr.unitsSold += s.qty;
      if (s.revenue !== null) {
        curr.revenue += s.revenue;
        curr.hasRevenue = true;
        totalRevenue += s.revenue;
        hasAnyRevenue = true;
      }
      if (s.cost !== null) {
        curr.cost += s.cost;
        totalCost += s.cost;
        hasAnyCost = true;
      }
      moleculeMap.set(s.molecule, curr);
    }

    let totalStockValue = 0;
    let hasAnyStockValue = false;

    for (const st of filteredStock) {
      const curr = moleculeMap.get(st.molecule) || {
        name: st.molecule,
        unitsSold: 0,
        revenue: 0,
        hasRevenue: false,
        cost: 0,
        stockValue: 0,
        hasStockValue: false,
      };
      if (st.stockValue !== null) {
        curr.stockValue += st.stockValue;
        curr.hasStockValue = true;
        totalStockValue += st.stockValue;
        hasAnyStockValue = true;
      }
      moleculeMap.set(st.molecule, curr);
    }

    const molecules = Array.from(moleculeMap.values()).sort(
      (a, b) => b.unitsSold - a.unitsSold || b.stockValue - a.stockValue
    );

    const fastMoving = molecules.filter((m) => m.unitsSold > 0).slice(0, 7);
    const topRevenueMolecules = molecules.filter((m) => m.hasRevenue && m.revenue > 0).slice(0, 7);

    const stockTurnover =
      hasAnyCost && totalCost > 0 && hasAnyStockValue && totalStockValue > 0
        ? Number(((totalCost * (365 / selectedPeriod)) / totalStockValue).toFixed(1))
        : null;

    return {
      caseMix,
      molecules,
      fastMoving,
      topRevenueMolecules,
      totalRevenue: hasAnyRevenue ? totalRevenue : null,
      totalStockValue: hasAnyStockValue ? totalStockValue : null,
      stockTurnover,
    };
  }, [
    periodFilteredAppointments,
    isSampleMode,
    samplePack.sales,
    samplePack.stock,
    dbSales,
    dbStock,
    todayIST,
    selectedPeriod,
    selectedBranchId,
    selectedDoctorId,
    cleanQuery,
  ]);

  const queueMetrics = useMemo(() => {
    const totalBookings = periodAllWithCancelled.length;
    const cancelledList = periodAllWithCancelled.filter((a) => a.isCancelled);
    const noShowList = periodAllWithCancelled.filter((a) => !a.isCancelled && a.isNoShow);
    const arrivedList = periodAllWithCancelled.filter((a) => !a.isCancelled && !a.isNoShow);
    const lateArrivedCount = arrivedList.filter((a) => a.isLate).length;

    const cancelRate = totalBookings > 0 ? Number(((cancelledList.length / totalBookings) * 100).toFixed(1)) : 0;
    const noShowRate = totalBookings > 0 ? Number(((noShowList.length / totalBookings) * 100).toFixed(1)) : 0;
    const lateRate = arrivedList.length > 0 ? Number(((lateArrivedCount / arrivedList.length) * 100).toFixed(1)) : 0;

    const reasonMap = new Map<string, number>();
    for (const c of cancelledList) {
      const rLabel = c.cancellationReason || 'Unspecified Reason';
      reasonMap.set(rLabel, (reasonMap.get(rLabel) || 0) + 1);
    }
    const reasons = Array.from(reasonMap.entries())
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);

    const waLinkSource = isSampleMode ? samplePack.waLinks : dbWaLinks;
    const scopedWaLinks = waLinkSource.filter((w) => {
      const diff = ageInDays(todayIST, w.dateKey);
      if (diff < 0 || diff >= selectedPeriod) return false;
      if (selectedBranchId && w.branchId && w.branchId !== selectedBranchId) return false;
      return true;
    });
    const linksSent = scopedWaLinks.length;
    const linkBookings = scopedWaLinks.filter((w) => w.booked).length;
    const waConversion = linksSent > 0 ? Number(((linkBookings / linksSent) * 100).toFixed(1)) : 0;

    const leavesSource = isSampleMode ? samplePack.leaves : dbLeaves;
    const openDays = new Set(periodAllWithCancelled.filter((a) => !a.isCancelled).map((a) => a.dateKey)).size;

    const quotaDoctors = activeDoctors.filter((d) => !selectedDoctorId || d.id === selectedDoctorId);
    const quotaRows = quotaDoctors.map((doc) => {
      const docAppts = allScopedWithCancelled.filter((a) => {
        const diff = ageInDays(todayIST, a.dateKey);
        if (diff < 0 || diff >= selectedPeriod) return false;
        return a.doctorId === doc.id && !a.isCancelled;
      });
      const leaveDaysCount = leavesSource.filter((l) => {
        const diff = ageInDays(todayIST, l.dateKey);
        return diff >= 0 && diff < selectedPeriod && l.doctorId === doc.id;
      }).length;
      const workDays = Math.max(openDays - leaveDaysCount, docAppts.length > 0 ? 1 : 0);
      const perDay = workDays > 0 ? docAppts.length / workDays : 0;
      const usedPct = doc.dailyQuota > 0 ? Number(((perDay / doc.dailyQuota) * 100).toFixed(1)) : 0;
      return {
        id: doc.id,
        name: doc.name,
        dailyQuota: doc.dailyQuota,
        perDay,
        usedPct,
      };
    });

    const completedCount = periodAllWithCancelled.filter((a) => a.isCompleted).length;
    const inProgressCount = periodAllWithCancelled.filter(
      (a) => !a.isCancelled && !a.isCompleted && a.status.toLowerCase().includes('progress')
    ).length;
    const waitingCount = periodAllWithCancelled.filter(
      (a) => !a.isCancelled && !a.isCompleted && !a.isNoShow && !a.status.toLowerCase().includes('progress')
    ).length;
    const todayRows = allScopedWithCancelled.filter((a) => a.dateKey === todayIST);
    const todayWaiting = todayRows.filter(
      (a) => !a.isCancelled && !a.isCompleted && !a.isNoShow && !a.status.toLowerCase().includes('progress')
    ).length;
    const todayInProgress = todayRows.filter(
      (a) => !a.isCancelled && !a.isCompleted && a.status.toLowerCase().includes('progress')
    ).length;

    const statusBreakdown = [
      {
        label: 'Waiting',
        count: waitingCount,
        pct: totalBookings > 0 ? Number(((waitingCount / totalBookings) * 100).toFixed(1)) : 0,
        color: '#F59E0B',
        barColor: 'rgba(245, 158, 11, 0.88)',
        badgeClass: 'bg-amber-50 text-amber-700 border-amber-200/80',
        note: todayWaiting > 0 ? `${todayWaiting} waiting today` : 'Active queue',
      },
      {
        label: 'In Progress',
        count: inProgressCount,
        pct: totalBookings > 0 ? Number(((inProgressCount / totalBookings) * 100).toFixed(1)) : 0,
        color: '#2563EB',
        barColor: 'rgba(37, 99, 235, 0.9)',
        badgeClass: 'bg-blue-50 text-[#2563EB] border-blue-200/80',
        note: todayInProgress > 0 ? `${todayInProgress} in chamber` : 'Consulting',
      },
      {
        label: 'Completed',
        count: completedCount,
        pct: totalBookings > 0 ? Number(((completedCount / totalBookings) * 100).toFixed(1)) : 0,
        color: '#10B981',
        barColor: 'rgba(16, 185, 129, 0.88)',
        badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
        note: 'Consultations finished',
      },
      {
        label: 'Cancelled',
        count: cancelledList.length,
        pct: cancelRate,
        color: '#F43F5E',
        barColor: 'rgba(244, 63, 94, 0.85)',
        badgeClass: 'bg-rose-50 text-rose-700 border-rose-200/80',
        note: noShowList.length > 0 ? `${noShowList.length} no-show` : 'Cancelled / reallocated',
      },
    ];

    return {
      totalBookings,
      cancellations: cancelledList.length,
      noShows: noShowList.length,
      arrivedCount: arrivedList.length,
      lateArrivedCount,
      cancelRate,
      noShowRate,
      lateRate,
      reasons,
      linksSent,
      linkBookings,
      waConversion,
      quotaRows,
      statusBreakdown,
      todayWaiting,
      todayInProgress,
    };
  }, [
    periodAllWithCancelled,
    allScopedWithCancelled,
    isSampleMode,
    samplePack.waLinks,
    samplePack.leaves,
    dbWaLinks,
    dbLeaves,
    todayIST,
    selectedPeriod,
    selectedBranchId,
    selectedDoctorId,
    activeDoctors,
  ]);

  const doctorColorMap = useMemo(() => {
    const map = new Map<string, string>();
    activeDoctors.forEach((doc, idx) => {
      map.set(doc.id, SERIES_PALETTE[idx % SERIES_PALETTE.length]);
    });
    return map;
  }, [activeDoctors]);

  const doctorReport = useMemo(() => {
    const shownDoctors = activeDoctors.filter((d) => !selectedDoctorId || d.id === selectedDoctorId);
    const shownBranches = activeBranches.filter((b) => !selectedBranchId || b.id === selectedBranchId);
    const leavesSource = isSampleMode ? samplePack.leaves : dbLeaves;

    const summariseDocRows = (rows: NormalizedAppointment[]) => {
      const consultedRows = rows.filter((r) => r.isCompleted);
      const baseRows = consultedRows.length > 0 ? consultedRows : rows.filter((r) => !r.isCancelled);
      const byBranch = shownBranches.map((b) => baseRows.filter((r) => r.branchId === b.id).length);
      const validDurations = baseRows
        .map((r) => r.durationMins)
        .filter((d): d is number => typeof d === 'number' && d > 0);
      const totalMins = validDurations.reduce((s, d) => s + d, 0);
      const avgMins = validDurations.length > 0 ? totalMins / validDurations.length : null;
      return {
        consulted: consultedRows.length,
        totalVisits: baseRows.length,
        byBranch,
        totalMins: validDurations.length > 0 ? totalMins : null,
        avgMins,
      };
    };

    const summary = shownDoctors.map((doc) => {
      const docRows = periodFilteredAppointments.filter((a) => a.doctorId === doc.id);
      const leaveDays = leavesSource.filter((l) => {
        const diff = ageInDays(todayIST, l.dateKey);
        return diff >= 0 && diff < selectedPeriod && l.doctorId === doc.id;
      }).length;
      return {
        id: doc.id,
        name: doc.name,
        color: doctorColorMap.get(doc.id) || SERIES_PALETTE[0],
        ...summariseDocRows(docRows),
        leaveDays,
      };
    });

    const trailing7Dates: string[] = [];
    for (let i = 6; i >= 0; i--) {
      trailing7Dates.push(shiftDateYmd(todayIST, -i));
    }

    const overviewDates = overviewDateFilter ? [overviewDateFilter] : trailing7Dates;
    const overviewDoctors = activeDoctors.filter((d) => !overviewDoctorId || d.id === overviewDoctorId);

    const dailyRows = overviewDates
      .slice()
      .reverse()
      .flatMap((dateKey) =>
        overviewDoctors.map((doc) => {
          const allForDay = allScopedWithCancelled.filter(
            (a) =>
              a.dateKey === dateKey &&
              a.doctorId === doc.id &&
              (!selectedBranchId || a.branchId === selectedBranchId)
          );
          const nonCancelled = allForDay.filter((a) => !a.isCancelled);
          const onLeave = leavesSource.some((l) => l.dateKey === dateKey && l.doctorId === doc.id);
          return {
            date: dateKey,
            doctorId: doc.id,
            name: doc.name,
            color: doctorColorMap.get(doc.id) || SERIES_PALETTE[0],
            booked: allForDay.length,
            ...summariseDocRows(nonCancelled),
            onLeave,
          };
        })
      )
      .sort((a, b) => b.date.localeCompare(a.date) || b.booked - a.booked || b.consulted - a.consulted);

    const leaves = leavesSource
      .filter((l) => ageInDays(todayIST, l.dateKey) < selectedPeriod && shownDoctors.some((d) => d.id === l.doctorId))
      .sort((a, b) => b.dateKey.localeCompare(a.dateKey))
      .map((l) => ({
        ...l,
        color: doctorColorMap.get(l.doctorId) || SERIES_PALETTE[0],
      }));

    return {
      branchNames: shownBranches.map((b) => b.name),
      summary,
      dayLabels: overviewDates,
      dailyRows,
      leaves,
    };
  }, [
    activeDoctors,
    activeBranches,
    doctorColorMap,
    selectedDoctorId,
    overviewDoctorId,
    selectedBranchId,
    isSampleMode,
    samplePack.leaves,
    dbLeaves,
    periodFilteredAppointments,
    allScopedWithCancelled,
    todayIST,
    selectedPeriod,
    overviewDateFilter,
  ]);

  const pagedDoctorSummary = useMemo(
    () => getPaginatedSlice(doctorReport.summary, doctorSummaryPage, DOCTOR_TABLE_PAGE_SIZE),
    [doctorReport.summary, doctorSummaryPage]
  );

  const pagedDoctorDaily = useMemo(
    () => getPaginatedSlice(doctorReport.dailyRows, doctorDailyPage, DOCTOR_TABLE_PAGE_SIZE),
    [doctorReport.dailyRows, doctorDailyPage]
  );

  const pagedDoctorLeaves = useMemo(
    () => getPaginatedSlice(doctorReport.leaves, doctorLeavesPage, DOCTOR_TABLE_PAGE_SIZE),
    [doctorReport.leaves, doctorLeavesPage]
  );

  const pagedDoctorQuota = useMemo(
    () => getPaginatedSlice(queueMetrics.quotaRows, doctorQuotaPage, DOCTOR_TABLE_PAGE_SIZE),
    [queueMetrics.quotaRows, doctorQuotaPage]
  );

  const patientRecordsData = useMemo(() => {
    const branchNameLookup = new Map<string, string>();
    for (const b of activeBranches) branchNameLookup.set(b.id, b.name);
    const doctorNameLookup = new Map<string, string>();
    for (const d of activeDoctors) doctorNameLookup.set(d.id, d.name);

    const useCustomRange = Boolean(patientFromDate || patientToDate);
    const baseSource = useCustomRange
      ? allScopedWithCancelled.filter((a) => {
          if (selectedBranchId && a.branchId !== selectedBranchId) return false;
          if (patientFromDate && a.dateKey < patientFromDate) return false;
          if (patientToDate && a.dateKey > patientToDate) return false;
          return true;
        })
      : periodAllWithCancelled;

    const q = patientSearch.trim().toLowerCase();

    const rows = baseSource
      .map((a) => {
        const bName = branchNameLookup.get(a.branchId) || branchName || 'Main Branch';
        const dName = doctorNameLookup.get(a.doctorId) || 'Assigned Doctor';
        return {
          ...a,
          branchName: bName,
          doctorName: dName,
        };
      })
      .filter((item) => {
        if (q) {
          const medsText = (item.medications || []).join(' ').toLowerCase();
          const haystack = [
            item.patientName,
            item.phone,
            item.id,
            item.doctorName,
            item.branchName,
            item.diagnosis || '',
            item.clinicalNotes || '',
            item.cancellationReason || '',
            medsText,
            item.status,
            item.dateKey,
          ]
            .join(' ')
            .toLowerCase();
          if (!haystack.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (b.dateKey !== a.dateKey) return b.dateKey.localeCompare(a.dateKey);
        return (b.hour ?? -1) - (a.hour ?? -1);
      });

    const uniqueKeys = new Set<string>();
    let completedCount = 0;
    let withRxCount = 0;

    for (const r of rows) {
      const key = r.patientId || `${r.patientName.toLowerCase()}-${r.phone}`;
      if (key) uniqueKeys.add(key);
      if (r.isCompleted) completedCount += 1;
      if ((r.medications || []).length > 0) withRxCount += 1;
    }

    return {
      rows,
      totalConsultations: rows.length,
      uniquePatients: uniqueKeys.size,
      completedCount,
      withRxCount,
    };
  }, [
    activeBranches,
    activeDoctors,
    allScopedWithCancelled,
    periodAllWithCancelled,
    selectedBranchId,
    branchName,
    patientFromDate,
    patientToDate,
    patientSearch,
  ]);

  const pagedPatientRecords = useMemo(
    () => getPaginatedSlice(patientRecordsData.rows, patientRecordsPage, 5),
    [patientRecordsData.rows, patientRecordsPage]
  );

  const inventoryAnalytics = useMemo(() => {
    const now = Date.now();
    const fromDateKey = new Date(now - selectedPeriod * DAY_MS).toISOString().slice(0, 10);

    const meds = invMeds.filter((m) => {
      if (m.is_active === false) return false;
      if (clinicId && m.clinic_id && String(m.clinic_id) !== clinicId) return false;
      if (selectedBranchId && m.location_id && String(m.location_id) !== selectedBranchId) return false;
      return true;
    });

    const medMap = new Map<string, Record<string, unknown>>();
    for (const m of meds) {
      if (m.id) medMap.set(String(m.id), m);
    }

    const batches = invBatches.filter((x) => {
      const mId = String(x.medicine_id || '');
      if (!medMap.has(mId)) return false;
      if (selectedBranchId && x.location_id && String(x.location_id) !== selectedBranchId) return false;
      return true;
    });

    const live = batches.filter((x) => {
      if (!x.expiry_date) return true;
      const expMs = new Date(String(x.expiry_date)).getTime();
      return Number.isNaN(expMs) || expMs >= now;
    });

    const expired = batches.filter((x) => {
      if (!x.expiry_date) return false;
      const expMs = new Date(String(x.expiry_date)).getTime();
      return !Number.isNaN(expMs) && expMs < now && (Number(x.available_quantity) || 0) > 0;
    });

    const dispensed: Record<string, number> = {};
    const flowMap: Record<string, { day: string; inQty: number; outQty: number }> = {};
    let wasteQty = 0;

    for (const mv of invMovements) {
      const mId = String(mv.medicine_id || '');
      if (!medMap.has(mId)) continue;
      const d = String(mv.date || '').slice(0, 10);
      if (d && d < fromDateKey) continue;
      const rawQty = Number(mv.quantity) || 0;
      const q = Math.abs(rawQty);
      const mType = String(mv.movement_type || '');

      if (d) {
        if (!flowMap[d]) flowMap[d] = { day: d.slice(5), inQty: 0, outQty: 0 };
        if (mType === 'Purchase' || (mType === 'Return' && rawQty > 0)) {
          flowMap[d].inQty += q;
        } else {
          flowMap[d].outQty += q;
        }
      }
      if (mType === 'Dispensing') {
        dispensed[mId] = (dispensed[mId] || 0) + q;
      }
      if (mType === 'Expired Stock' || mType === 'Damaged Stock') {
        wasteQty += q;
      }
    }

    const stockQtyByMed: Record<string, number> = {};
    for (const x of live) {
      const mId = String(x.medicine_id || '');
      stockQtyByMed[mId] = (stockQtyByMed[mId] || 0) + (Number(x.available_quantity) || 0);
    }

    const avgCostForMed = (medId: string) => {
      const mBatches = batches.filter(
        (x) => String(x.medicine_id || '') === medId && (Number(x.available_quantity) || 0) > 0
      );
      const totalQ = mBatches.reduce((s, x) => s + (Number(x.available_quantity) || 0), 0);
      if (!totalQ) return 0;
      const totalV = mBatches.reduce(
        (s, x) => s + (Number(x.available_quantity) || 0) * (Number(x.purchase_price) || 0),
        0
      );
      return totalV / totalQ;
    };

    const rows = meds.map((m) => {
      const id = String(m.id);
      const qty = stockQtyByMed[id] || 0;
      const disp = dispensed[id] || 0;
      const perDay = disp / selectedPeriod;
      const min = Number(m.minimum_stock_level) || 0;
      const sellingPrice = Number(m.selling_price) || 0;
      return {
        id,
        name: String(m.brand_name || m.generic_name || 'Medicine'),
        generic: String(m.generic_name || ''),
        category: String(m.category || 'General'),
        qty,
        min,
        dispensed: disp,
        daysLeft: perDay > 0 ? Math.floor(qty / perDay) : null,
        suggest: Math.max(0, Math.ceil(perDay * 30 - qty)),
        margin: sellingPrice > 0 ? ((sellingPrice - avgCostForMed(id)) / sellingPrice) * 100 : 0,
      };
    });

    const val = (arr: Record<string, unknown>[]) =>
      arr.reduce((s, x) => s + (Number(x.available_quantity) || 0) * (Number(x.purchase_price) || 0), 0);

    const cost = val(live);
    const retail = live.reduce(
      (s, x) => s + (Number(x.available_quantity) || 0) * (Number(x.selling_price) || 0),
      0
    );
    const lowRows = rows.filter((r) => r.qty > 0 && r.qty < r.min);
    const outRows = rows.filter((r) => r.qty === 0);

    const soon = (days: number) =>
      live.filter((x) => {
        if (!x.expiry_date) return false;
        const expMs = new Date(String(x.expiry_date)).getTime();
        return !Number.isNaN(expMs) && expMs - now <= days * DAY_MS;
      });

    const expiryList = [...soon(90), ...expired]
      .map((x) => {
        const med = medMap.get(String(x.medicine_id || ''));
        const qty = Number(x.available_quantity) || 0;
        const expStr = String(x.expiry_date || '');
        const expMs = new Date(expStr).getTime();
        return {
          medicine: String(med?.brand_name || med?.generic_name || 'Medicine'),
          batch: String(x.batch_number || '—'),
          expiry: expStr.slice(0, 10) || '—',
          qty,
          value: qty * (Number(x.purchase_price) || 0),
          status: !Number.isNaN(expMs) && expMs < now ? 'Expired' : 'Expiring',
        };
      })
      .sort((p, q) => new Date(p.expiry).getTime() - new Date(q.expiry).getTime());

    const catMap: Record<string, number> = {};
    for (const x of live) {
      const med = medMap.get(String(x.medicine_id || ''));
      const cat = String(med?.category || 'General');
      catMap[cat] = (catMap[cat] || 0) + (Number(x.available_quantity) || 0) * (Number(x.purchase_price) || 0);
    }

    const spendMap: Record<string, number> = {};
    const supMap: Record<string, number> = {};
    let boughtQty = 0;

    for (const p of invPurchases) {
      if (clinicId && p.clinic_id && String(p.clinic_id) !== clinicId) continue;
      if (selectedBranchId && p.location_id && String(p.location_id) !== selectedBranchId) continue;
      const pDate = String(p.purchase_date || '');
      if (pDate && pDate < fromDateKey) continue;
      const mo = pDate.slice(0, 7) || 'Unknown';
      const amt = Number(p.total_purchase_amount) || 0;
      const sup = String(p.supplier_name || 'Direct Supplier');
      spendMap[mo] = (spendMap[mo] || 0) + amt;
      supMap[sup] = (supMap[sup] || 0) + amt;
      boughtQty += Number(p.quantity_purchased) || 0;
    }

    return {
      rows,
      cost,
      retail,
      lowRows,
      outRows,
      expiryList,
      exp: {
        expired: val(expired),
        d30: val(soon(30)),
        d60: val(soon(60)),
        d90: val(soon(90)),
        expiredN: expired.length,
      },
      flow: Object.values(flowMap).sort((p, q) => p.day.localeCompare(q.day)),
      top: [...rows].sort((p, q) => q.dispensed - p.dispensed).filter((r) => r.dispensed > 0).slice(0, 10),
      dead: rows.filter((r) => r.qty > 0 && r.dispensed === 0),
      cats: Object.entries(catMap)
        .map(([name, value]) => ({ name, value }))
        .sort((p, q) => q.value - p.value),
      spend: Object.entries(spendMap)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([month, amount]) => ({ month, amount })),
      suppliers: Object.entries(supMap)
        .map(([name, amount]) => ({ name, amount }))
        .sort((p, q) => q.amount - p.amount),
      wastePct: boughtQty > 0 ? (wasteQty / boughtQty) * 100 : 0,
      reorder: rows
        .filter((r) => (r.min > 0 && r.qty < r.min) || (r.daysLeft !== null && r.daysLeft <= 14))
        .sort((p, q) => (p.daysLeft ?? 0) - (q.daysLeft ?? 0)),
    };
  }, [invMeds, invBatches, invMovements, invPurchases, selectedPeriod, selectedBranchId, clinicId]);

  const pagedDeadStock = useMemo(
    () => getPaginatedSlice(inventoryAnalytics.dead, deadStockPage, DOCTOR_TABLE_PAGE_SIZE),
    [inventoryAnalytics.dead, deadStockPage]
  );

  const pagedExpiryList = useMemo(
    () => getPaginatedSlice(inventoryAnalytics.expiryList, expiryPage, DOCTOR_TABLE_PAGE_SIZE),
    [inventoryAnalytics.expiryList, expiryPage]
  );

  const pagedSuppliers = useMemo(
    () => getPaginatedSlice(inventoryAnalytics.suppliers, supplierPage, DOCTOR_TABLE_PAGE_SIZE),
    [inventoryAnalytics.suppliers, supplierPage]
  );

  const pagedReorder = useMemo(
    () => getPaginatedSlice(inventoryAnalytics.reorder, reorderPage, DOCTOR_TABLE_PAGE_SIZE),
    [inventoryAnalytics.reorder, reorderPage]
  );

  const invCategoryChartData: ChartConfiguration<'doughnut'>['data'] = useMemo(
    () => ({
      labels: inventoryAnalytics.cats.map((c) => c.name),
      datasets: [
        {
          data: inventoryAnalytics.cats.map((c) => Math.round(c.value)),
          backgroundColor: inventoryAnalytics.cats.map((_, i) => SERIES_PALETTE[i % SERIES_PALETTE.length]),
          borderWidth: 2,
          borderColor: '#FFFFFF',
          hoverOffset: 6,
        },
      ],
    }),
    [inventoryAnalytics.cats]
  );

  const invTopDispensedChartData: ChartConfiguration<'bar'>['data'] = useMemo(
    () => ({
      labels: inventoryAnalytics.top.map((r) => r.name),
      datasets: [
        {
          label: 'Units Dispensed',
          data: inventoryAnalytics.top.map((r) => r.dispensed),
          backgroundColor: 'rgba(16, 185, 129, 0.88)',
          borderRadius: 6,
          barThickness: 18,
        },
      ],
    }),
    [inventoryAnalytics.top]
  );

  const invMovementChartData: ChartConfiguration<'line'>['data'] = useMemo(
    () => ({
      labels: inventoryAnalytics.flow.map((f) => f.day),
      datasets: [
        {
          label: 'Stock In',
          data: inventoryAnalytics.flow.map((f) => f.inQty),
          borderColor: '#10B981',
          backgroundColor: 'rgba(16, 185, 129, 0.12)',
          borderWidth: 2,
          tension: 0.3,
          pointRadius: 2,
          fill: true,
        },
        {
          label: 'Stock Out',
          data: inventoryAnalytics.flow.map((f) => f.outQty),
          borderColor: '#F59E0B',
          backgroundColor: 'rgba(245, 158, 11, 0.08)',
          borderWidth: 2,
          tension: 0.3,
          pointRadius: 2,
          fill: false,
        },
      ],
    }),
    [inventoryAnalytics.flow]
  );

  const invSpendChartData: ChartConfiguration<'bar'>['data'] = useMemo(
    () => ({
      labels: inventoryAnalytics.spend.map((s) => s.month),
      datasets: [
        {
          label: 'Purchase Spend (INR)',
          data: inventoryAnalytics.spend.map((s) => Math.round(s.amount)),
          backgroundColor: 'rgba(37, 99, 235, 0.88)',
          borderRadius: 6,
          maxBarThickness: 38,
        },
      ],
    }),
    [inventoryAnalytics.spend]
  );

  const getPatientHistoryForRecord = useCallback(
    (record: NormalizedAppointment) => {
      const branchNameLookup = new Map<string, string>();
      for (const b of activeBranches) branchNameLookup.set(b.id, b.name);
      const doctorNameLookup = new Map<string, string>();
      for (const d of activeDoctors) doctorNameLookup.set(d.id, d.name);

      const targetId = record.patientId;
      const targetPhone = record.phone;
      const targetName = record.patientName.toLowerCase();

      return allScopedWithCancelled
        .filter((a) => {
          if (targetId && a.patientId) return a.patientId === targetId;
          if (targetPhone && a.phone) return a.phone === targetPhone;
          return a.patientName.toLowerCase() === targetName;
        })
        .map((a) => {
          const modalMeds = modalRxByApptId.get(a.id);
          return {
            ...a,
            medications: modalMeds && modalMeds.length > 0 ? modalMeds : a.medications,
            branchName: branchNameLookup.get(a.branchId) || branchName || 'Main Branch',
            doctorName: doctorNameLookup.get(a.doctorId) || 'Assigned Doctor',
          };
        })
        .sort((a, b) => {
          if (b.dateKey !== a.dateKey) return b.dateKey.localeCompare(a.dateKey);
          return (b.hour ?? -1) - (a.hour ?? -1);
        });
    },
    [allScopedWithCancelled, activeBranches, activeDoctors, branchName, modalRxByApptId]
  );

  useEffect(() => {
    const pId = selectedPatientRecord?.patientId;
    if (!pId || pId.startsWith('sample-')) {
      setModalRxByApptId(new Map());
      return;
    }
    let active = true;
    enterpriseCLMSService
      .fetchPatientMedicalProfile(pId, clinicId)
      .then((profile) => {
        if (!active || !profile?.success || !Array.isArray(profile.visits)) return;
        const map = new Map<string, string[]>();
        for (const v of profile.visits) {
          if (!v?.appointment_id || !Array.isArray(v.prescriptions)) continue;
          const meds = v.prescriptions.map((p) => {
            const name = String(p.medicine_name || 'Prescribed Medicine').trim();
            const qty = Number(p.dispensed_quantity) || 0;
            const instr = [p.dosage, p.instructions].map((x) => String(x || '').trim()).filter(Boolean).join(' • ');
            return `${name}${qty > 0 ? ` ×${qty}` : ''}${instr ? ` (${instr})` : ''}`;
          });
          if (meds.length > 0) map.set(String(v.appointment_id), meds);
        }
        setModalRxByApptId(map);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [selectedPatientRecord, clinicId]);

  const selectedPatientHistory = useMemo(() => {
    if (!selectedPatientRecord) return [];
    return getPatientHistoryForRecord(selectedPatientRecord);
  }, [selectedPatientRecord, getPatientHistoryForRecord]);

  const exportConsultationsToExcel = async (
    rowsToExport: Array<NormalizedAppointment & { branchName: string; doctorName: string }>,
    sheetName: string,
    fileName: string
  ) => {
    if (rowsToExport.length === 0 || isExportingExcel) return;
    setIsExportingExcel(true);
    try {
      const XLSX = await import('xlsx');
      const exportRows = rowsToExport.map((r, idx) => ({
        '#': idx + 1,
        Date: r.dateKey,
        Time: r.hour !== null ? `${String(r.hour).padStart(2, '0')}:00` : '—',
        'Patient Name': r.patientName || 'Walk-in Patient',
        Phone: r.phone || '—',
        Age: r.patientAge ?? '—',
        Gender: r.patientGender || '—',
        Branch: r.branchName,
        Doctor: r.doctorName,
        Channel: r.channel === 'whatsapp' ? 'WhatsApp' : 'Walk-in',
        Status: r.isNoShow && !r.isCancelled ? 'No-Show' : r.status,
        'Duration (mins)': r.durationMins ?? '—',
        Diagnosis: r.diagnosis || '—',
        'Clinical Notes': r.clinicalNotes || '—',
        'Prescribed Medicines': (r.medications || []).length > 0 ? (r.medications || []).join(', ') : '—',
        'Next Visit': r.nextVisitDate || '—',
        'Cancellation Reason': r.cancellationReason || '—',
      }));

      const ws = XLSX.utils.json_to_sheet(exportRows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, sheetName);
      XLSX.writeFile(wb, fileName);
    } catch (err) {
      console.error('Excel export failed:', err);
    } finally {
      setIsExportingExcel(false);
    }
  };

  const handleExportPatientExcel = async () => {
    await exportConsultationsToExcel(
      patientRecordsData.rows,
      'Patient Consultations',
      `patient-consultations-${todayIST}.xlsx`
    );
  };

  const handleExportSinglePatientExcel = async (record: NormalizedAppointment) => {
    const history = getPatientHistoryForRecord(record);
    const safeName = (record.patientName || 'patient').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    await exportConsultationsToExcel(
      history,
      'Patient History',
      `${safeName}-history-${todayIST}.xlsx`
    );
  };

  const handleExportPatientPdf = () => {
    if (patientRecordsData.rows.length === 0 || typeof window === 'undefined') return;
    const printWin = window.open('', '_blank', 'width=1120,height=780');
    if (!printWin) return;

    const escapeHtml = (val: string) =>
      val
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

    const rowsHtml = patientRecordsData.rows
      .map((r, idx) => {
        const statusLabel = r.isNoShow && !r.isCancelled ? 'No-Show' : r.status;
        const medsText = (r.medications || []).length > 0 ? (r.medications || []).join(', ') : '—';
        const ageGender = [r.patientAge ? `${r.patientAge}y` : '', r.patientGender || ''].filter(Boolean).join(' / ') || '—';
        return `<tr>
          <td>${idx + 1}</td>
          <td>${escapeHtml(r.dateKey)}${r.hour !== null ? ` ${String(r.hour).padStart(2, '0')}:00` : ''}</td>
          <td><strong>${escapeHtml(r.patientName || 'Walk-in Patient')}</strong><br/><span class="sub">${escapeHtml(r.phone || '—')} • ${escapeHtml(ageGender)}</span></td>
          <td>${escapeHtml(r.doctorName)}<br/><span class="sub">${escapeHtml(r.branchName)}</span></td>
          <td>${escapeHtml(r.channel === 'whatsapp' ? 'WhatsApp' : 'Walk-in')}</td>
          <td>${escapeHtml(statusLabel)}</td>
          <td>${escapeHtml(r.diagnosis || '—')}${r.clinicalNotes ? `<br/><span class="sub">${escapeHtml(r.clinicalNotes.slice(0, 90))}</span>` : ''}</td>
          <td>${escapeHtml(medsText)}</td>
        </tr>`;
      })
      .join('');

    const rangeText =
      patientFromDate || patientToDate
        ? `${patientFromDate || 'Start'} to ${patientToDate || 'Today'}`
        : periodSubtitle;

    printWin.document.write(`<!doctype html>
      <html>
        <head>
          <title>Patient & Consultation Report (${escapeHtml(todayIST)})</title>
          <style>
            @page { size: landscape; margin: 12mm; }
            body { font-family: Arial, Helvetica, sans-serif; color: #16191E; margin: 0; padding: 16px; }
            .hdr { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #E2E8F0; padding-bottom: 10px; margin-bottom: 14px; }
            .hdr h1 { margin: 0; font-size: 18px; }
            .hdr p { margin: 4px 0 0; font-size: 11px; color: #64748B; }
            .meta { text-align: right; font-size: 11px; color: #475569; }
            table { width: 100%; border-collapse: collapse; font-size: 11px; }
            th { background: #F8FAFC; color: #475569; text-align: left; padding: 7px 8px; border-bottom: 1px solid #CBD5E1; font-size: 10px; text-transform: uppercase; }
            td { padding: 7px 8px; border-bottom: 1px solid #E2E8F0; vertical-align: top; }
            .sub { color: #64748B; font-size: 10px; }
          </style>
        </head>
        <body>
          <div class="hdr">
            <div>
              <h1>Patient & Consultation Report</h1>
              <p>Clinic: ${escapeHtml(branchName || 'All Branches')} • Period: ${escapeHtml(rangeText)}${patientSearch ? ` • Search: "${escapeHtml(patientSearch)}"` : ''}</p>
            </div>
            <div class="meta">
              <div>Generated: ${escapeHtml(todayIST)}</div>
              <div>Patients: ${patientRecordsData.uniquePatients} • Consultations: ${patientRecordsData.totalConsultations}</div>
            </div>
          </div>
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Date</th>
                <th>Patient</th>
                <th>Doctor & Branch</th>
                <th>Channel</th>
                <th>Status</th>
                <th>Diagnosis & Notes</th>
                <th>Medicines</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
          <script>window.onload = function() { window.print(); };</script>
        </body>
      </html>`);
    printWin.document.close();
  };

  const handlePrintSinglePatient = (record: NormalizedAppointment) => {
    if (typeof window === 'undefined') return;
    const history = getPatientHistoryForRecord(record);
    const printWin = window.open('', '_blank', 'width=960,height=780');
    if (!printWin) return;

    const escapeHtml = (val: string) =>
      val
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

    const completedVisits = history.filter((v) => v.isCompleted).length;
    const cancelledVisits = history.filter((v) => v.isCancelled).length;
    const ageGender =
      [record.patientAge ? `${record.patientAge} yrs` : '', record.patientGender || ''].filter(Boolean).join(' • ') ||
      '—';

    const visitsHtml = history
      .map((v, idx) => {
        const statusLabel = v.isNoShow && !v.isCancelled ? 'No-Show' : v.status;
        const medsText = (v.medications || []).length > 0 ? (v.medications || []).join(', ') : '—';
        return `<tr>
          <td>${idx + 1}</td>
          <td>${escapeHtml(v.dateKey)}${v.hour !== null ? `<br/><span class="sub">${String(v.hour).padStart(2, '0')}:00</span>` : ''}</td>
          <td><strong>${escapeHtml(v.doctorName)}</strong><br/><span class="sub">${escapeHtml(v.branchName)}</span></td>
          <td>${escapeHtml(v.channel === 'whatsapp' ? 'WhatsApp' : 'Walk-in')}<br/><span class="sub">${escapeHtml(statusLabel)}</span></td>
          <td>${escapeHtml(v.diagnosis || '—')}${v.clinicalNotes ? `<br/><span class="sub">${escapeHtml(v.clinicalNotes)}</span>` : ''}${v.nextVisitDate ? `<br/><span class="sub" style="color:#2563EB">Next Visit: ${escapeHtml(v.nextVisitDate)}</span>` : ''}${v.cancellationReason ? `<br/><span class="sub" style="color:#E11D48">Cancelled: ${escapeHtml(v.cancellationReason)}</span>` : ''}</td>
          <td>${escapeHtml(medsText)}</td>
        </tr>`;
      })
      .join('');

    printWin.document.write(`<!doctype html>
      <html>
        <head>
          <title>${escapeHtml(record.patientName || 'Patient')} - Overall Consultation Summary</title>
          <style>
            @page { size: portrait; margin: 14mm; }
            body { font-family: Arial, Helvetica, sans-serif; color: #16191E; margin: 0; padding: 16px; }
            .hdr { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #E2E8F0; padding-bottom: 10px; margin-bottom: 14px; }
            .hdr h1 { margin: 0; font-size: 18px; }
            .hdr p { margin: 4px 0 0; font-size: 11px; color: #64748B; }
            .card { background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 8px; padding: 12px 14px; margin-bottom: 16px; display: flex; justify-content: space-between; gap: 16px; flex-wrap: wrap; font-size: 12px; }
            .card strong { display: block; font-size: 14px; margin-bottom: 3px; }
            .stats { display: flex; gap: 18px; font-size: 11px; color: #475569; align-items: center; }
            .stats span strong { font-size: 14px; color: #16191E; }
            table { width: 100%; border-collapse: collapse; font-size: 11px; }
            th { background: #F8FAFC; color: #475569; text-align: left; padding: 7px 8px; border-bottom: 1px solid #CBD5E1; font-size: 10px; text-transform: uppercase; }
            td { padding: 7px 8px; border-bottom: 1px solid #E2E8F0; vertical-align: top; }
            .sub { color: #64748B; font-size: 10px; }
          </style>
        </head>
        <body>
          <div class="hdr">
            <div>
              <h1>Patient Overall Consultation Summary</h1>
              <p>Clinic: ${escapeHtml(branchName || 'All Branches')}</p>
            </div>
            <div style="font-size:11px;color:#475569;">Generated: ${escapeHtml(todayIST)}</div>
          </div>
          <div class="card">
            <div>
              <strong>${escapeHtml(record.patientName || 'Walk-in Patient')}</strong>
              <span class="sub">Phone: ${escapeHtml(record.phone || '—')} • ${escapeHtml(ageGender)}</span>
            </div>
            <div class="stats">
              <span><strong>${history.length}</strong>Total Visits</span>
              <span><strong>${completedVisits}</strong>Completed</span>
              <span><strong>${cancelledVisits}</strong>Cancelled</span>
            </div>
          </div>
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Date</th>
                <th>Doctor & Branch</th>
                <th>Channel & Status</th>
                <th>Diagnosis & Notes</th>
                <th>Prescribed Medicines</th>
              </tr>
            </thead>
            <tbody>${visitsHtml}</tbody>
          </table>
          <script>window.onload = function() { window.print(); };</script>
        </body>
      </html>`);
    printWin.document.close();
  };

  const branchChartData: ChartConfiguration<'bar'>['data'] = useMemo(
    () => ({
      labels: branchComparisonRows.map((b) => b.name),
      datasets: [
        {
          label: 'Visits',
          data: branchComparisonRows.map((b) => b.total),
          backgroundColor: 'rgba(37, 99, 235, 0.9)',
          hoverBackgroundColor: '#1D4ED8',
          borderRadius: 6,
          maxBarThickness: 40,
        },
      ],
    }),
    [branchComparisonRows]
  );

  const branchChartOptions: ChartConfiguration<'bar'>['options'] = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      layout: { padding: { top: 20 } },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: '#1E293B',
          padding: 10,
          cornerRadius: 10,
        },
      },
      scales: {
        x: { grid: { display: false }, border: { display: false }, ticks: { color: '#475569', font: { size: 11, weight: 'bold' } } },
        y: { beginAtZero: true, grace: '18%', border: { display: false }, grid: { color: '#F1F5F9' }, ticks: { precision: 0, color: '#94A3B8', font: { size: 11 } } },
      },
    }),
    []
  );

  const footfallColumnChartData: ChartConfiguration<'bar'>['data'] = useMemo(
    () => ({
      labels: monthlyBuckets.map((m) => m.shortLabel),
      datasets: [
        {
          label: 'Walk-in Patients',
          data: monthlyBuckets.map((m) => m.walkin),
          backgroundColor: 'rgba(37, 99, 235, 0.9)',
          hoverBackgroundColor: '#1D4ED8',
          borderRadius: 6,
          borderSkipped: false,
          barPercentage: 0.72,
          categoryPercentage: 0.68,
        },
        {
          label: 'WhatsApp Bookings',
          data: monthlyBuckets.map((m) => m.whatsapp),
          backgroundColor: 'rgba(16, 185, 129, 0.88)',
          hoverBackgroundColor: '#059669',
          borderRadius: 6,
          borderSkipped: false,
          barPercentage: 0.72,
          categoryPercentage: 0.68,
        },
      ],
    }),
    [monthlyBuckets]
  );

  const footfallColumnChartOptions: ChartConfiguration<'bar'>['options'] = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: {
          position: 'top',
          align: 'end',
          labels: {
            usePointStyle: true,
            pointStyle: 'circle',
            boxWidth: 8,
            boxHeight: 8,
            padding: 16,
            color: '#475569',
            font: { size: 11, weight: 'bold', family: 'Inter, system-ui, sans-serif' },
          },
        },
        tooltip: {
          backgroundColor: '#1E293B',
          titleColor: '#F8FAFC',
          bodyColor: '#CBD5E1',
          borderColor: 'rgba(148, 163, 184, 0.25)',
          borderWidth: 1,
          padding: 12,
          cornerRadius: 10,
          callbacks: {
            title: (items) => monthlyBuckets[items[0]?.dataIndex ?? 0]?.fullLabel || '',
            afterBody: (items) => {
              const bucket = monthlyBuckets[items[0]?.dataIndex ?? 0];
              if (!bucket) return '';
              const growthTxt =
                bucket.momGrowthPct !== null
                  ? ` (${bucket.momGrowthPct >= 0 ? '+' : ''}${bucket.momGrowthPct}% MoM)`
                  : '';
              return `\nTotal Intake: ${bucket.total} patients${growthTxt}`;
            },
          },
        },
      },
      scales: {
        x: { grid: { display: false }, border: { display: false }, ticks: { color: '#64748B', font: { size: 11, weight: 'bold' } } },
        y: { beginAtZero: true, border: { display: false }, grid: { color: '#F1F5F9' }, ticks: { precision: 0, color: '#94A3B8', font: { size: 11 } } },
      },
    }),
    [monthlyBuckets]
  );

  const monthlyTrendChartData: ChartConfiguration<'line'>['data'] = useMemo(
    () => ({
      labels: monthlyBuckets.map((m) => m.shortLabel),
      datasets: [
        {
          label: 'Total Monthly Footfall',
          data: monthlyBuckets.map((m) => m.total),
          borderColor: '#2563EB',
          backgroundColor: (context: ScriptableContext<'line'>) => {
            const chart = context.chart;
            const { ctx, chartArea } = chart;
            if (!chartArea) return 'rgba(37, 99, 235, 0.14)';
            const gradient = ctx.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
            gradient.addColorStop(0, 'rgba(37, 99, 235, 0.24)');
            gradient.addColorStop(1, 'rgba(37, 99, 235, 0.01)');
            return gradient;
          },
          fill: true,
          tension: 0.36,
          borderWidth: 2.5,
          pointRadius: 4,
          pointHoverRadius: 6,
          pointBackgroundColor: '#FFFFFF',
          pointBorderColor: '#2563EB',
          pointBorderWidth: 2.5,
        },
      ],
    }),
    [monthlyBuckets]
  );

  const monthlyTrendChartOptions: ChartConfiguration<'line'>['options'] = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: '#1E293B',
          padding: 12,
          cornerRadius: 10,
          callbacks: {
            title: (items) => monthlyBuckets[items[0]?.dataIndex ?? 0]?.fullLabel || '',
            label: (item) => {
              const bucket = monthlyBuckets[item.dataIndex];
              return bucket ? ` Total Footfall: ${bucket.total} patients` : '';
            },
            afterLabel: (item) => {
              const bucket = monthlyBuckets[item.dataIndex];
              if (!bucket) return '';
              const momLine =
                bucket.momGrowthPct !== null
                  ? ` Intake Growth: ${bucket.momGrowthPct >= 0 ? '+' : ''}${bucket.momGrowthPct}% vs prev month`
                  : ' Intake Growth: Baseline month';
              return [` Walk-in: ${bucket.walkin} · WhatsApp: ${bucket.whatsapp}`, momLine];
            },
          },
        },
      },
      scales: {
        x: { grid: { display: false }, border: { display: false }, ticks: { color: '#64748B', font: { size: 11, weight: 'bold' } } },
        y: { beginAtZero: true, border: { display: false }, grid: { color: '#F1F5F9' }, ticks: { precision: 0, color: '#94A3B8', font: { size: 11 } } },
      },
    }),
    [monthlyBuckets]
  );

  const peakHoursChartData: ChartConfiguration<'bar'>['data'] = useMemo(() => {
    const { buckets, maxHourTotal } = hourlyData;
    const barColors = buckets.map((b) => {
      if (maxHourTotal === 0 || b.total === 0) return 'rgba(226, 232, 240, 0.7)';
      if (b.total === maxHourTotal) return '#2563EB';
      if (b.total >= maxHourTotal * 0.75) return '#3B82F6';
      if (b.total >= maxHourTotal * 0.45) return '#60A5FA';
      return '#BFDBFE';
    });

    return {
      labels: buckets.map((b) => b.label),
      datasets: [
        {
          label: 'Arrivals',
          data: buckets.map((b) => b.total),
          backgroundColor: barColors,
          hoverBackgroundColor: '#1D4ED8',
          borderRadius: 6,
          borderSkipped: false,
          barPercentage: 0.68,
        },
      ],
    };
  }, [hourlyData]);

  const peakHoursChartOptions: ChartConfiguration<'bar'>['options'] = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: '#1E293B',
          padding: 12,
          cornerRadius: 10,
          callbacks: {
            title: (items) => {
              const b = hourlyData.buckets[items[0]?.dataIndex ?? 0];
              return b ? `${b.label} Arrival Window` : '';
            },
            label: (item) => {
              const b = hourlyData.buckets[item.dataIndex];
              return b ? ` Total Arrivals: ${b.total} patient${b.total === 1 ? '' : 's'}` : '';
            },
            afterLabel: (item) => {
              const b = hourlyData.buckets[item.dataIndex];
              return b ? ` Walk-in: ${b.walkin} · WhatsApp: ${b.whatsapp}` : '';
            },
          },
        },
      },
      scales: {
        x: { grid: { display: false }, border: { display: false }, ticks: { color: '#64748B', maxRotation: 0, autoSkip: true, font: { size: 10, weight: 'bold' } } },
        y: { beginAtZero: true, border: { display: false }, grid: { color: '#F1F5F9' }, ticks: { precision: 0, color: '#94A3B8', font: { size: 11 } } },
      },
    }),
    [hourlyData]
  );

  const caseMixDoughnutData: ChartConfiguration<'doughnut'>['data'] = useMemo(
    () => ({
      labels: clinicalAndPharmacy.caseMix.map((c) => c.label),
      datasets: [
        {
          data: clinicalAndPharmacy.caseMix.map((c) => c.count),
          backgroundColor: SERIES_PALETTE.slice(0, clinicalAndPharmacy.caseMix.length),
          borderWidth: 2,
          borderColor: '#FFFFFF',
          hoverOffset: 6,
        },
      ],
    }),
    [clinicalAndPharmacy.caseMix]
  );

  const caseMixDoughnutOptions: ChartConfiguration<'doughnut'>['options'] = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      cutout: '64%',
      plugins: {
        legend: {
          position: 'right',
          labels: { usePointStyle: true, pointStyle: 'circle', boxWidth: 8, padding: 14, color: '#475569', font: { size: 11, weight: 'bold' } },
        },
        tooltip: { backgroundColor: '#1E293B', padding: 10, cornerRadius: 10 },
      },
    }),
    []
  );

  const fastMoleculesChartData: ChartConfiguration<'bar'>['data'] = useMemo(
    () => ({
      labels: clinicalAndPharmacy.fastMoving.map((m) => m.name),
      datasets: [
        {
          label: 'Units Sold',
          data: clinicalAndPharmacy.fastMoving.map((m) => m.unitsSold),
          backgroundColor: 'rgba(37, 99, 235, 0.88)',
          hoverBackgroundColor: '#1D4ED8',
          borderRadius: 6,
          barThickness: 20,
        },
      ],
    }),
    [clinicalAndPharmacy.fastMoving]
  );

  const horizontalBarOptions: ChartConfiguration<'bar'>['options'] = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      indexAxis: 'y',
      layout: { padding: { right: 42 } },
      plugins: { legend: { display: false }, tooltip: { backgroundColor: '#1E293B', padding: 10, cornerRadius: 10 } },
      scales: {
        x: { beginAtZero: true, border: { display: false }, grid: { color: '#F1F5F9' }, ticks: { precision: 0, color: '#94A3B8', font: { size: 11 } } },
        y: { grid: { display: false }, border: { display: false }, ticks: { color: '#334155', font: { size: 11, weight: 'bold' } } },
      },
    }),
    []
  );

  const cancelReasonsChartData: ChartConfiguration<'bar'>['data'] = useMemo(
    () => ({
      labels: queueMetrics.reasons.map((r) => r.label),
      datasets: [
        {
          label: 'Cancellations',
          data: queueMetrics.reasons.map((r) => r.count),
          backgroundColor: queueMetrics.reasons.map((_, i) => CANCEL_PALETTE[i % CANCEL_PALETTE.length]),
          borderRadius: 6,
          maxBarThickness: 36,
        },
      ],
    }),
    [queueMetrics.reasons]
  );

  const cancelReasonsBarOptions: ChartConfiguration<'bar'>['options'] = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      layout: { padding: { top: 20 } },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: '#1E293B',
          padding: 10,
          cornerRadius: 10,
          callbacks: {
            label: (item) => {
              const count = Number(item.raw) || 0;
              const total = queueMetrics.reasons.reduce((s, r) => s + r.count, 0);
              const pct = total > 0 ? ((count / total) * 100).toFixed(1) : '0.0';
              return ` Cancellations: ${count} (${pct}%)`;
            },
          },
        },
      },
      scales: {
        x: {
          grid: { display: false },
          border: { display: false },
          ticks: {
            color: '#475569',
            font: { size: 10, weight: 'bold' },
            maxRotation: 0,
            callback: function (_val, index) {
              const label = queueMetrics.reasons[index]?.label || '';
              return label.length > 18 ? `${label.slice(0, 16)}…` : label;
            },
          },
        },
        y: {
          beginAtZero: true,
          grace: '20%',
          border: { display: false },
          grid: { color: '#F1F5F9' },
          ticks: { precision: 0, color: '#94A3B8', font: { size: 11 } },
        },
      },
    }),
    [queueMetrics.reasons]
  );

  const queueStatusChartData: ChartConfiguration<'bar'>['data'] = useMemo(
    () => ({
      labels: queueMetrics.statusBreakdown.map((s) => s.label),
      datasets: [
        {
          label: 'Appointments',
          data: queueMetrics.statusBreakdown.map((s) => s.count),
          backgroundColor: queueMetrics.statusBreakdown.map((s) => s.barColor),
          borderRadius: 6,
          barThickness: 22,
        },
      ],
    }),
    [queueMetrics.statusBreakdown]
  );

  const waConversionChartData: ChartConfiguration<'bar'>['data'] = useMemo(
    () => ({
      labels: ['Links Sent', 'Bookings Made'],
      datasets: [
        {
          label: 'Count',
          data: [queueMetrics.linksSent, queueMetrics.linkBookings],
          backgroundColor: ['rgba(59, 130, 246, 0.85)', 'rgba(16, 185, 129, 0.88)'],
          borderRadius: 6,
          barThickness: 26,
        },
      ],
    }),
    [queueMetrics.linksSent, queueMetrics.linkBookings]
  );

  const doctorQuotaChartData: ChartConfiguration<'bar'>['data'] = useMemo(
    () => ({
      labels: queueMetrics.quotaRows.map((q) => q.name),
      datasets: [
        {
          label: 'Quota Used %',
          data: queueMetrics.quotaRows.map((q) => q.usedPct),
          backgroundColor: queueMetrics.quotaRows.map((q) => (q.usedPct >= 85 ? '#F59E0B' : '#2563EB')),
          borderRadius: 6,
          maxBarThickness: 36,
        },
      ],
    }),
    [queueMetrics.quotaRows]
  );

  const doctorPatientsBranchChartData: ChartConfiguration<'bar'>['data'] = useMemo(() => {
    return {
      labels: doctorReport.summary.map((d) => d.name),
      datasets: [
        {
          label: 'Patients',
          data: doctorReport.summary.map((d) => d.totalVisits),
          backgroundColor: doctorReport.summary.map((d) => d.color),
          hoverBackgroundColor: doctorReport.summary.map((d) => d.color),
          borderRadius: 6,
          maxBarThickness: 36,
        },
      ],
    };
  }, [doctorReport.summary]);

  const doctorPatientsChartOptions: ChartConfiguration<'bar'>['options'] = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      layout: { padding: { top: 20 } },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: '#1E293B',
          padding: 12,
          cornerRadius: 10,
          callbacks: {
            label: (item) => {
              const doc = doctorReport.summary[item.dataIndex];
              if (!doc) return '';
              return ` Patients: ${doc.totalVisits.toLocaleString('en-IN')} (${doc.consulted.toLocaleString('en-IN')} completed)`;
            },
            afterLabel: (item) => {
              const doc = doctorReport.summary[item.dataIndex];
              if (!doc) return '';
              const lines = [
                ` Total Time: ${doc.totalMins !== null ? formatHoursMins(doc.totalMins) : 'N/A'}`,
                ` Avg / Patient: ${doc.avgMins !== null ? `${doc.avgMins.toFixed(1)} min` : 'N/A'}`,
              ];
              if (doctorReport.branchNames.length > 1) {
                doctorReport.branchNames.forEach((bn, idx) => {
                  lines.push(` ${bn}: ${(doc.byBranch[idx] ?? 0).toLocaleString('en-IN')}`);
                });
              }
              return lines;
            },
          },
        },
      },
      scales: {
        x: { grid: { display: false }, border: { display: false }, ticks: { color: '#475569', font: { size: 11, weight: 'bold' } } },
        y: { beginAtZero: true, grace: '18%', border: { display: false }, grid: { color: '#F1F5F9' }, ticks: { precision: 0, color: '#94A3B8', font: { size: 11 } } },
      },
    }),
    [doctorReport.summary, doctorReport.branchNames]
  );

  const doctorBookedVsSeenChartData: ChartConfiguration<'bar'>['data'] = useMemo(() => {
    const isSingleDay = doctorReport.dayLabels.length === 1;
    return {
      labels: doctorReport.dayLabels.map((d) => d.slice(5)),
      datasets: [
        {
          label: 'Booked',
          data: doctorReport.dayLabels.map((day) =>
            doctorReport.dailyRows.filter((r) => r.date === day).reduce((s, r) => s + r.booked, 0)
          ),
          backgroundColor: 'rgba(37, 99, 235, 0.85)',
          borderRadius: 4,
          maxBarThickness: 28,
          barPercentage: 0.7,
          categoryPercentage: isSingleDay ? 0.32 : 0.72,
        },
        {
          label: 'Consulted',
          data: doctorReport.dayLabels.map((day) =>
            doctorReport.dailyRows.filter((r) => r.date === day).reduce((s, r) => s + r.consulted, 0)
          ),
          backgroundColor: 'rgba(16, 185, 129, 0.88)',
          borderRadius: 4,
          maxBarThickness: 28,
          barPercentage: 0.7,
          categoryPercentage: isSingleDay ? 0.32 : 0.72,
        },
      ],
    };
  }, [doctorReport.dayLabels, doctorReport.dailyRows]);

  const multiBarChartOptions: ChartConfiguration<'bar'>['options'] = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      layout: { padding: { top: 22 } },
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: '#1E293B',
          padding: 12,
          cornerRadius: 10,
          callbacks: {
            title: (items) => doctorReport.dayLabels[items[0]?.dataIndex ?? 0] || '',
            afterBody: (items) => {
              const day = doctorReport.dayLabels[items[0]?.dataIndex ?? 0];
              if (!day) return '';
              const active = doctorReport.dailyRows.filter(
                (r) => r.date === day && (r.booked > 0 || r.consulted > 0)
              );
              if (active.length === 0) return '\nNo appointments';
              return ['', ...active.map((r) => `${r.name}: ${r.consulted}/${r.booked} consulted`)];
            },
          },
        },
      },
      scales: {
        x: { grid: { display: false }, border: { display: false }, ticks: { color: '#64748B', font: { size: 11, weight: 'bold' } } },
        y: { beginAtZero: true, grace: '20%', border: { display: false }, grid: { color: '#F1F5F9' }, ticks: { precision: 0, color: '#94A3B8', font: { size: 11 } } },
      },
    }),
    [doctorReport.dayLabels, doctorReport.dailyRows]
  );

  const periodSubtitle = useMemo(() => {
    const opt = PERIOD_OPTIONS.find((p) => p.id === selectedPeriod);
    return opt ? opt.label : 'Last 30 Days';
  }, [selectedPeriod]);

  const hasAnyMonthlyFootfall = monthlyBuckets.some((m) => m.total > 0);
  const hasAnyHourlyFootfall = hourlyData.maxHourTotal > 0;

  return (
    <motion.section
      key="analytics-view"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      className="space-y-6 pb-8 overscroll-contain"
    >
      <EcgActionLoader isLoading={isLoading} fullscreen={true} text="Loading clinic analytics..." />

      {/* Editorial Header + Tabs & Filters */}
      <div className="bg-white rounded-2xl border border-[#ECEEF2] p-6 sm:p-8 shadow-2xs space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="min-w-0">
            <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400 block">
              Clinic Analytics • {periodSubtitle}
            </span>
            <div className="mt-1.5 flex items-center gap-2.5 flex-wrap">
              <h2 className="text-base sm:text-lg font-semibold text-[#16191E]">
                Clinic Performance &amp; Operations
              </h2>
              {branchName && (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-blue-50 text-[#2563EB] border border-blue-200/70">
                  {branchName}
                </span>
              )}
              {isSampleMode ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 text-amber-800 border border-amber-200/80">
                  <Sparkles className="w-3 h-3 text-amber-600" />
                  Sample preview data
                </span>
              ) : realAppointments.length === 0 ? (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-slate-50 text-slate-600 border border-slate-200">
                  No Recorded Visits Yet
                </span>
              ) : null}
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Understand clinic activity, patient flow &amp; operational efficiency.
            </p>
          </div>

          {realAppointments.length === 0 && (
            <button
              type="button"
              onClick={() => {
                setShowSamplePreview((prev) => !prev);
                resetDoctorPages();
              }}
              className={`self-start lg:self-auto px-4 py-2 rounded-full text-xs font-medium border transition cursor-pointer inline-flex items-center gap-1.5 ${
                showSamplePreview
                  ? 'bg-amber-50 text-amber-800 border-amber-300'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-[#2563EB] hover:text-white hover:border-[#2563EB]'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{showSamplePreview ? 'Exit Sample Preview' : 'Preview Sample Data'}</span>
            </button>
          )}
        </div>

        <div className="pt-5 border-t border-slate-100 flex flex-col 2xl:flex-row 2xl:items-center justify-between gap-3">
          <div className="flex items-center gap-1 bg-slate-50 border border-[#ECEEF2] rounded-full p-1 overflow-x-auto w-fit max-w-full [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {[
              { id: 'footfall' as const, label: 'Patient Visits' },
              { id: 'clinical' as const, label: 'Case Mix & Pharmacy' },
              { id: 'queue' as const, label: 'Queue & Bookings' },
              { id: 'doctors' as const, label: 'Doctors' },
            ].map((tabItem) => {
              const isActive = activeTab === tabItem.id;
              return (
                <button
                  key={tabItem.id}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => setActiveTab(tabItem.id)}
                  className={`relative px-3.5 py-1.5 text-xs font-medium rounded-full transition-colors cursor-pointer whitespace-nowrap flex-shrink-0 ${
                    isActive ? 'text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {isActive && (
                    <motion.div
                      layoutId="activeAnalyticsMainTab"
                      className="absolute inset-0 bg-[#2563EB] rounded-full shadow-2xs"
                      transition={{ type: 'spring', damping: 25, stiffness: 400 }}
                    />
                  )}
                  <span className="relative z-10">{tabItem.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-1.5 flex-shrink-0">
            <label className="flex items-center gap-1 bg-slate-50/80 border border-[#ECEEF2] rounded-full px-2.5 py-1 text-[11px] text-slate-600">
              <Building2 className="w-3 h-3 text-slate-400 flex-shrink-0" />
              <select
                aria-label="Filter by branch"
                value={selectedBranchId}
                onChange={(e) => {
                  setSelectedBranchId(e.target.value);
                  resetDoctorPages();
                }}
                className="bg-transparent font-medium text-slate-700 focus:outline-hidden cursor-pointer pr-0.5 max-w-[120px] truncate"
              >
                <option value="">All Branches</option>
                {activeBranches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex items-center gap-1 bg-slate-50/80 border border-[#ECEEF2] rounded-full px-2.5 py-1 text-[11px] text-slate-600">
              <Calendar className="w-3 h-3 text-slate-400 flex-shrink-0" />
              <select
                aria-label="Filter by period"
                value={String(selectedPeriod)}
                onChange={(e) => {
                  setSelectedPeriod(Number(e.target.value) as PeriodDays);
                  resetDoctorPages();
                }}
                className="bg-transparent font-medium text-slate-700 focus:outline-hidden cursor-pointer pr-0.5 max-w-[110px]"
              >
                {PERIOD_OPTIONS.map((p) => (
                  <option key={p.id} value={String(p.id)}>
                    {p.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex items-center gap-1 bg-slate-50/80 border border-[#ECEEF2] rounded-full px-2.5 py-1 text-[11px] text-slate-600">
              <Stethoscope className="w-3 h-3 text-slate-400 flex-shrink-0" />
              <select
                aria-label="Filter by doctor"
                value={selectedDoctorId}
                onChange={(e) => {
                  const nextDocId = e.target.value;
                  setSelectedDoctorId(nextDocId);
                  setOverviewDoctorId(nextDocId);
                  resetDoctorPages();
                }}
                className="bg-transparent font-medium text-slate-700 focus:outline-hidden cursor-pointer pr-0.5 max-w-[120px] truncate"
              >
                <option value="">All Doctors</option>
                {activeDoctors.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>
      </div>

      {fetchError && (
        <div className="rounded-2xl bg-amber-50/90 border border-amber-200 px-5 py-3 flex items-center gap-2.5 text-xs text-amber-900">
          <AlertCircle className="w-4 h-4 text-amber-600 flex-shrink-0" />
          <span>Historical database query returned a notice ({fetchError}). Showing available active queue data.</span>
        </div>
      )}

      {cleanQuery && (
        <div className="rounded-2xl bg-blue-50/80 border border-blue-200/80 px-5 py-2.5 text-xs text-blue-800 flex items-center justify-between gap-2">
          <span>
            Filtered analytics by query: <strong>&ldquo;{searchQuery}&rdquo;</strong>
          </span>
          <span className="font-medium">{activeFootfallOnly.length} matching visits</span>
        </div>
      )}

      {activeTab === 'footfall' && (
        <>
          <motion.div
            variants={staggerContainer}
            initial="hidden"
            animate="visible"
            className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
          >
            <motion.div
              variants={fadeScale}
              className="bg-white rounded-2xl p-5 sm:p-6 border border-[#ECEEF2] shadow-2xs flex items-center justify-between min-w-0"
            >
              <div className="min-w-0 pr-3">
                <span className="text-[11px] font-medium text-slate-400 uppercase tracking-wider block mb-1">
                  Total Patient Visits
                </span>
                <div className="flex items-baseline gap-2">
                  <span className="text-xl sm:text-2xl font-semibold text-[#16191E] tabular-nums">
                    <AnimatedCounter target={kpiMetrics.totalPatients} />
                  </span>
                  <span className="text-[11px] text-slate-400">{periodSubtitle}</span>
                </div>
                <div className="flex items-center gap-1.5 mt-1.5 text-[11px] flex-wrap">
                  <span className="font-medium text-[#2563EB]">{kpiMetrics.walkinCount} Walk-in</span>
                  <span className="text-slate-300">•</span>
                  <span className="font-medium text-emerald-600">{kpiMetrics.whatsappCount} WhatsApp</span>
                </div>
              </div>
              <div className="w-10 h-10 rounded-full border border-blue-100 bg-blue-50 text-[#2563EB] flex items-center justify-center flex-shrink-0">
                <Users className="w-4 h-4 stroke-[1.9]" />
              </div>
            </motion.div>

            <motion.div
              variants={fadeScale}
              className="bg-white rounded-2xl p-5 sm:p-6 border border-[#ECEEF2] shadow-2xs flex items-center justify-between min-w-0"
            >
              <div className="min-w-0 pr-3">
                <span className="text-[11px] font-medium text-slate-400 uppercase tracking-wider block mb-1">
                  Avg Consultation
                </span>
                <div className="flex items-baseline gap-1.5">
                  {kpiMetrics.avgDurationMins !== null ? (
                    <>
                      <span className="text-xl sm:text-2xl font-semibold text-[#16191E] tabular-nums">
                        {kpiMetrics.avgDurationMins.toFixed(1)}
                      </span>
                      <span className="text-xs font-medium text-slate-500">min</span>
                    </>
                  ) : (
                    <span className="text-xl font-semibold text-slate-400">N/A</span>
                  )}
                </div>
                <p className="text-[11px] text-slate-500 mt-1.5 truncate">{kpiMetrics.durationLabel}</p>
              </div>
              <div className="w-10 h-10 rounded-full border border-slate-200 bg-slate-50 text-slate-700 flex items-center justify-center flex-shrink-0">
                <Clock className="w-4 h-4 stroke-[1.9]" />
              </div>
            </motion.div>

            <motion.div
              variants={fadeScale}
              className="bg-white rounded-2xl p-5 sm:p-6 border border-[#ECEEF2] shadow-2xs flex flex-col justify-between min-w-0"
            >
              <div className="flex items-center justify-between">
                <div className="min-w-0 pr-3">
                  <span className="text-[11px] font-medium text-slate-400 uppercase tracking-wider block mb-1">
                    WhatsApp Booking
                  </span>
                  <span className="text-xl sm:text-2xl font-semibold text-emerald-700 tabular-nums block">
                    {kpiMetrics.whatsappSharePct}%
                  </span>
                  <p className="text-[11px] text-slate-500 mt-1">
                    {kpiMetrics.totalPatients > 0
                      ? `${kpiMetrics.whatsappCount} of ${kpiMetrics.totalPatients} visits`
                      : 'No visits recorded'}
                  </p>
                </div>
                <div className="w-10 h-10 rounded-full border border-emerald-100 bg-emerald-50 text-emerald-600 flex items-center justify-center flex-shrink-0">
                  <MessageSquare className="w-4 h-4 stroke-[1.9]" />
                </div>
              </div>
              <div className="w-full h-1.5 bg-slate-100 rounded-full mt-3 overflow-hidden">
                <div
                  className="h-full bg-emerald-500 rounded-full transition-all duration-500"
                  style={{ width: `${Math.min(100, Math.max(0, kpiMetrics.whatsappSharePct))}%` }}
                />
              </div>
            </motion.div>

            <motion.div
              variants={fadeScale}
              className="bg-white rounded-2xl p-5 sm:p-6 border border-[#ECEEF2] shadow-2xs flex items-center justify-between min-w-0"
            >
              <div className="min-w-0 pr-3">
                <span className="text-[11px] font-medium text-slate-400 uppercase tracking-wider block mb-1">
                  New Patient Visits
                </span>
                <div className="flex items-baseline gap-2">
                  {kpiMetrics.newPatientVisits !== null ? (
                    <span className="text-xl sm:text-2xl font-semibold text-[#16191E] tabular-nums">
                      <AnimatedCounter target={kpiMetrics.newPatientVisits} />
                    </span>
                  ) : (
                    <span className="text-xl font-semibold text-slate-400">N/A</span>
                  )}
                </div>
                <p className="text-[11px] text-slate-500 mt-1.5">First-time patients in period</p>
              </div>
              <div className="w-10 h-10 rounded-full border border-blue-100 bg-blue-50 text-[#2563EB] flex items-center justify-center flex-shrink-0">
                <UserPlus className="w-4 h-4 stroke-[1.9]" />
              </div>
            </motion.div>
          </motion.div>

          {/* Branch Comparison Card */}
          <div className="bg-white rounded-2xl p-6 sm:p-7 border border-[#ECEEF2] shadow-2xs space-y-5">
            <div className="flex items-end justify-between gap-3 flex-wrap">
              <div>
                <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400 block">
                  Multi-Branch View • {periodSubtitle}
                </span>
                <h3 className="mt-1 text-base font-semibold text-[#16191E]">
                  Branch Comparison
                </h3>
              </div>
              <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-[11px] font-medium text-slate-600">
                {branchComparisonRows.length} {branchComparisonRows.length === 1 ? 'Branch' : 'Branches'}
              </span>
            </div>

            {branchComparisonRows.length === 0 ? (
              <p className="text-xs text-slate-400 py-6 border-y border-slate-200/80 text-center">
                No clinic branches found.
              </p>
            ) : (
              <>
                {branchComparisonRows.length > 1 && (
                  <div className="relative w-full h-[190px]">
                    <ChartCanvas type="bar" data={branchChartData} options={branchChartOptions} showValues={true} />
                  </div>
                )}
                <div className="overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden border-t border-slate-200/80 pt-1">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200/80 text-[10px] font-semibold text-slate-400 uppercase tracking-wider whitespace-nowrap">
                        <th className="py-2.5 pr-2 w-8">#</th>
                        <th className="py-2.5 px-2">Branch</th>
                        <th className="py-2.5 px-2 text-right">Visits</th>
                        <th className="py-2.5 px-2 text-right">Avg Consult</th>
                        <th className="py-2.5 pl-2 text-right">WhatsApp Share</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {branchComparisonRows.map((row, index) => (
                        <tr key={row.id} className="hover:bg-slate-50/80 transition-colors whitespace-nowrap">
                          <td className="py-3 pr-2 text-xs font-medium text-slate-400 tabular-nums">
                            {String(index + 1).padStart(2, '0')}
                          </td>
                          <td className="py-3 px-2 font-medium text-[#16191E]">{row.name}</td>
                          <td className="py-3 px-2 text-right font-semibold text-[#16191E] tabular-nums">
                            {row.total.toLocaleString('en-IN')}
                          </td>
                          <td className="py-3 px-2 text-right font-medium text-slate-600 tabular-nums">
                            {row.avgMins !== null ? `${row.avgMins.toFixed(1)} min` : 'N/A'}
                          </td>
                          <td className="py-3 pl-2 text-right font-medium text-emerald-600 tabular-nums">
                            {row.whatsappShare.toFixed(1)}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6">
            <div className="lg:col-span-7 bg-white rounded-2xl p-6 sm:p-7 border border-[#ECEEF2] shadow-2xs flex flex-col justify-between min-w-0">
              <div className="flex items-start justify-between gap-3 mb-5">
                <div>
                  <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400 block">
                    Booking Sources
                  </span>
                  <h3 className="mt-1 text-base font-semibold text-[#16191E]">
                    How Patients Booked (Walk-in vs. WhatsApp)
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Monthly column comparison of Walk-in visits vs. WhatsApp appointments.
                  </p>
                </div>
                <div className="w-10 h-10 rounded-full border border-blue-100 bg-blue-50 flex items-center justify-center text-[#2563EB] flex-shrink-0">
                  <BarChart3 className="w-4 h-4" />
                </div>
              </div>

              <div className="relative w-full h-[260px] sm:h-[300px]">
                {hasAnyMonthlyFootfall ? (
                  <ChartCanvas type="bar" data={footfallColumnChartData} options={footfallColumnChartOptions} />
                ) : (
                  <div className="h-full flex flex-col items-center justify-center text-center bg-slate-50/70 rounded-xl border border-dashed border-slate-200 p-6">
                    <BarChart3 className="w-8 h-8 text-slate-300 mb-2" />
                    <p className="text-xs font-medium text-slate-600">No monthly channel data available yet</p>
                    <p className="text-[11px] text-slate-400 mt-1 max-w-xs">
                      Monthly Walk-in and WhatsApp counts will populate automatically as clinic visits are logged.
                    </p>
                  </div>
                )}
              </div>
            </div>

            <div className="lg:col-span-5 bg-white rounded-2xl p-6 sm:p-7 border border-[#ECEEF2] shadow-2xs flex flex-col justify-between min-w-0">
              <div className="mb-5">
                <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400 block">
                  Hourly Pattern • IST
                </span>
                <div className="mt-1 flex items-center gap-2 flex-wrap">
                  <h3 className="text-base font-semibold text-[#16191E]">
                    Busiest Hours (Peak Arrival)
                  </h3>
                  {hourlyData.peakHours.length > 0 && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-blue-50 text-[#2563EB] border border-blue-200/70">
                      <Activity className="w-3 h-3" />
                      Peak: {hourlyData.peakHours.map((p) => p.label).join(', ')} ({hourlyData.maxHourTotal} pts)
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Hourly arrival breakdown ({periodSubtitle}).
                </p>
              </div>

              <div className="relative w-full h-[260px] sm:h-[300px]">
                {hasAnyHourlyFootfall ? (
                  <ChartCanvas type="bar" data={peakHoursChartData} options={peakHoursChartOptions} />
                ) : (
                  <div className="h-full flex flex-col items-center justify-center text-center bg-slate-50/70 rounded-xl border border-dashed border-slate-200 p-6">
                    <Clock className="w-8 h-8 text-slate-300 mb-2" />
                    <p className="text-xs font-medium text-slate-600">No hourly arrival pattern in this period</p>
                    <p className="text-[11px] text-slate-400 mt-1 max-w-xs">
                      Select a wider period or record check-ins to reveal busiest consultation hours.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6">
            <div className="lg:col-span-7 bg-white rounded-2xl p-6 sm:p-7 border border-[#ECEEF2] shadow-2xs flex flex-col justify-between min-w-0">
              <div className="flex items-start justify-between gap-3 mb-5">
                <div>
                  <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400 block">
                    6-Month Growth
                  </span>
                  <div className="mt-1 flex items-center gap-2 flex-wrap">
                    <h3 className="text-base font-semibold text-[#16191E]">
                      Monthly Patient Intake Growth
                    </h3>
                    {kpiMetrics.latestMomGrowth !== null && (
                      <span
                        className={`inline-flex items-center gap-0.5 text-[11px] font-medium px-2.5 py-0.5 rounded-full border ${
                          kpiMetrics.latestMomGrowth >= 0
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200/70'
                            : 'bg-rose-50 text-rose-700 border-rose-200/70'
                        }`}
                      >
                        {kpiMetrics.latestMomGrowth >= 0 ? (
                          <TrendingUp className="w-3 h-3" />
                        ) : (
                          <TrendingDown className="w-3 h-3" />
                        )}
                        {kpiMetrics.latestMomGrowth >= 0 ? '+' : ''}
                        {kpiMetrics.latestMomGrowth}% MoM
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Monthly patient visit trends over the past 6 months.
                  </p>
                </div>
                <div className="w-10 h-10 rounded-full border border-blue-100 bg-blue-50 flex items-center justify-center text-[#2563EB] flex-shrink-0">
                  <TrendingUp className="w-4 h-4" />
                </div>
              </div>

              <div className="relative w-full h-[250px] sm:h-[280px]">
                {hasAnyMonthlyFootfall ? (
                  <ChartCanvas type="line" data={monthlyTrendChartData} options={monthlyTrendChartOptions} />
                ) : (
                  <div className="h-full flex flex-col items-center justify-center text-center bg-slate-50/70 rounded-xl border border-dashed border-slate-200 p-6">
                    <TrendingUp className="w-8 h-8 text-slate-300 mb-2" />
                    <p className="text-xs font-medium text-slate-600">Monthly growth curve awaiting visits</p>
                    <p className="text-[11px] text-slate-400 mt-1 max-w-xs">
                      Month-over-month footfall growth requires recorded visits across consecutive months.
                    </p>
                  </div>
                )}
              </div>
            </div>

            <div className="lg:col-span-5 bg-white rounded-2xl p-6 sm:p-7 border border-[#ECEEF2] shadow-2xs flex flex-col min-w-0">
              <div className="flex items-start justify-between gap-3 mb-5">
                <div>
                  <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400 block">
                    Monthly Patient Summary
                  </span>
                  <h3 className="mt-1 text-base font-semibold text-[#16191E]">
                    Monthly Patient Trends
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Walk-in and WhatsApp patient visits with monthly growth trends.
                  </p>
                </div>
                <div className="w-10 h-10 rounded-full border border-slate-200 bg-slate-50 flex items-center justify-center text-slate-600 flex-shrink-0">
                  <Calendar className="w-4 h-4" />
                </div>
              </div>

              <div className="overflow-x-auto border-y border-slate-200/80 flex-1">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200/80 text-[10px] font-semibold text-slate-400 uppercase tracking-wider whitespace-nowrap">
                      <th className="py-2.5 pr-2 w-8">#</th>
                      <th className="py-2.5 px-2">Month</th>
                      <th className="py-2.5 px-2 text-right">Total</th>
                      <th className="py-2.5 pl-2 text-right">Growth</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {monthlyBuckets.map((m, idx) => (
                      <tr key={m.monthKey} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3 pr-2 text-[11px] font-medium text-slate-400 tabular-nums align-middle">
                          {String(idx + 1).padStart(2, '0')}
                        </td>
                        <td className="py-3 px-2 min-w-0">
                          <span className="font-medium text-[#16191E] block">{m.fullLabel}</span>
                          <span className="text-[11px] text-slate-500">
                            <span className="text-[#2563EB] font-medium">{m.walkin}</span> walk-in •{' '}
                            <span className="text-emerald-600 font-medium">{m.whatsapp}</span> WhatsApp
                          </span>
                        </td>
                        <td className="py-3 px-2 text-right font-semibold text-[#16191E] tabular-nums whitespace-nowrap">
                          {m.total}
                        </td>
                        <td className="py-3 pl-2 text-right whitespace-nowrap">
                          {m.momGrowthPct === null ? (
                            <span className="text-[11px] text-slate-400">—</span>
                          ) : (
                            <span
                              className={`inline-flex items-center justify-center px-2 py-0.5 rounded-full text-[11px] font-medium tabular-nums ${
                                m.momGrowthPct >= 0
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : 'bg-rose-50 text-rose-700'
                              }`}
                            >
                              {m.momGrowthPct >= 0 ? '+' : ''}
                              {m.momGrowthPct}%
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl p-6 sm:p-7 border border-[#ECEEF2] shadow-2xs space-y-5">
            <div>
              <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400 block">
                Patient Records • {patientRecordsData.uniquePatients} Patients • {patientRecordsData.totalConsultations} Visits
              </span>
              <h3 className="mt-1 text-base font-semibold text-[#16191E]">
                Patient &amp; Consultation Records
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Search patient visits and export reports.
              </p>
            </div>

            <div className="flex flex-col lg:flex-row lg:items-center gap-2.5">
              <div className="flex-1 min-w-0 relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={patientSearch}
                  onChange={(e) => {
                    setPatientSearch(e.target.value);
                    setPatientRecordsPage(1);
                  }}
                  placeholder="Search patient, phone, diagnosis, notes, medicine..."
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50/70 text-[#16191E] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#2563EB]"
                />
              </div>

              <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 flex-shrink-0">
                <input
                  type="date"
                  value={patientFromDate}
                  onChange={(e) => {
                    setPatientFromDate(e.target.value);
                    setPatientRecordsPage(1);
                  }}
                  aria-label="From date"
                  className="px-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50/70 text-[#16191E] focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#2563EB]"
                />
                <input
                  type="date"
                  value={patientToDate}
                  onChange={(e) => {
                    setPatientToDate(e.target.value);
                    setPatientRecordsPage(1);
                  }}
                  aria-label="To date"
                  className="px-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50/70 text-[#16191E] focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#2563EB]"
                />
                {(patientSearch || patientFromDate || patientToDate) && (
                  <button
                    type="button"
                    onClick={() => {
                      setPatientSearch('');
                      setPatientFromDate('');
                      setPatientToDate('');
                      setPatientRecordsPage(1);
                    }}
                    title="Reset patient filters"
                    aria-label="Reset patient filters"
                    className="p-2 rounded-xl border border-slate-200 bg-white text-slate-500 hover:text-slate-800 hover:bg-slate-50 flex-shrink-0 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleExportPatientExcel()}
                  disabled={patientRecordsData.rows.length === 0 || isExportingExcel}
                  title="Download Excel"
                  aria-label="Download Excel"
                  className="p-2 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100/70 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer flex-shrink-0"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleExportPatientPdf}
                  disabled={patientRecordsData.rows.length === 0}
                  title="Download PDF"
                  aria-label="Download PDF"
                  className="p-2 rounded-xl border border-blue-200 bg-blue-50 text-[#2563EB] hover:bg-blue-100/70 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer flex-shrink-0"
                >
                  <FileText className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleExportPatientPdf}
                  disabled={patientRecordsData.rows.length === 0}
                  title="Print All"
                  aria-label="Print All"
                  className="p-2 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-[#2563EB] disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer flex-shrink-0"
                >
                  <Printer className="w-4 h-4" />
                </button>
              </div>
            </div>

            {patientRecordsData.rows.length === 0 ? (
              <div className="py-12 text-center bg-slate-50/70 rounded-xl border border-dashed border-slate-200">
                <Search className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                <p className="text-xs font-medium text-slate-600">No patient or consultation records match your filters.</p>
                <p className="text-[11px] text-slate-400 mt-1">Try adjusting the search text, date range, status, or branch filter.</p>
              </div>
            ) : (
              <>
                <div className="overflow-x-auto border-y border-slate-200/80">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200/80 text-[10px] font-semibold text-slate-400 uppercase tracking-wider whitespace-nowrap">
                        <th className="py-2.5 pr-2 w-8">#</th>
                        <th className="py-2.5 px-2">Date</th>
                        <th className="py-2.5 px-2">Patient</th>
                        <th className="py-2.5 px-2">Doctor &amp; Branch</th>
                        <th className="py-2.5 pl-2 text-right">Details</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {pagedPatientRecords.rows.map((r, idx) => (
                          <tr key={r.id} className="hover:bg-slate-50/70 transition-colors align-top">
                            <td className="py-3 pr-2 text-[11px] font-medium text-slate-400 tabular-nums">
                              {String(pagedPatientRecords.startIndex + idx).padStart(2, '0')}
                            </td>
                            <td className="py-3 px-2 whitespace-nowrap tabular-nums">
                              <span className="font-medium text-[#16191E] block">{r.dateKey}</span>
                              <span className="text-[11px] text-slate-400">
                                {r.hour !== null ? `${String(r.hour).padStart(2, '0')}:00` : '—'}
                              </span>
                            </td>
                            <td className="py-3 px-2 min-w-[160px]">
                              <span className="font-medium text-[#16191E] block">
                                {r.patientName || 'Walk-in Patient'}
                              </span>
                              <span className="text-[11px] text-slate-500">
                                {r.phone || 'No phone'}
                                {r.patientAge ? ` • ${r.patientAge}y` : ''}
                                {r.patientGender ? ` • ${r.patientGender}` : ''}
                              </span>
                            </td>
                            <td className="py-3 px-2 min-w-[150px]">
                              <span className="font-medium text-slate-700 block">{r.doctorName}</span>
                              <span className="text-[11px] text-slate-400">{r.branchName}</span>
                            </td>
                            <td className="py-3 pl-2 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => setSelectedPatientRecord(r)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-[11px] font-medium text-slate-700 hover:bg-slate-50 hover:text-[#2563EB] transition-colors cursor-pointer"
                              >
                                <Eye className="w-3 h-3" />
                                <span>View</span>
                              </button>
                            </td>
                          </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <DoctorTablePagination
                  currentPage={pagedPatientRecords.currentPage}
                  totalPages={pagedPatientRecords.totalPages}
                  totalItems={patientRecordsData.rows.length}
                  startIndex={pagedPatientRecords.startIndex}
                  endIndex={pagedPatientRecords.endIndex}
                  itemName="records"
                  onPageChange={setPatientRecordsPage}
                />
              </>
            )}
          </div>
        </>
      )}

      {activeTab === 'clinical' && (
        <>
          <div className="bg-white rounded-2xl p-6 sm:p-7 border border-[#ECEEF2] shadow-2xs space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400 block">
                  Pharmacy Stock &amp; Inventory • {periodSubtitle}
                </span>
                <h3 className="mt-1 text-base font-semibold text-[#16191E]">
                  Stock and Inventory Analytics
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Batch expiry tracking, stock movement, purchase spend, and reorder alerts.
                </p>
              </div>

              <div className="flex items-center gap-1 bg-slate-50 border border-[#ECEEF2] rounded-full p-1 overflow-x-auto max-w-full [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {(
                  [
                    { id: 'overview', label: 'Overview' },
                    { id: 'expiry', label: 'Expiry' },
                    { id: 'movement', label: 'Movement' },
                    { id: 'purchases', label: 'Purchases' },
                    { id: 'reorder', label: 'Reorder' },
                  ] as const
                ).map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => setPharmacySubTab(sub.id)}
                    className={`px-3.5 py-1.5 text-xs font-medium rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                      pharmacySubTab === sub.id
                        ? 'bg-[#2563EB] text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {sub.label}
                  </button>
                ))}
              </div>
            </div>

            {pharmacySubTab === 'overview' && (
              <div className="space-y-5">
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="rounded-xl border border-[#ECEEF2] bg-slate-50/60 p-3.5">
                    <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400 block">Medicines</span>
                    <span className="text-lg font-semibold text-[#16191E] tabular-nums mt-1 block">
                      {inventoryAnalytics.rows.length}
                    </span>
                  </div>
                  <div className="rounded-xl border border-[#ECEEF2] bg-slate-50/60 p-3.5">
                    <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400 block">Stock Value (Cost)</span>
                    <span className="text-lg font-semibold text-[#16191E] tabular-nums mt-1 block">
                      {formatINR(inventoryAnalytics.cost)}
                    </span>
                  </div>
                  <div className="rounded-xl border border-[#ECEEF2] bg-slate-50/60 p-3.5">
                    <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400 block">Retail Value</span>
                    <span className="text-lg font-semibold text-emerald-700 tabular-nums mt-1 block">
                      {formatINR(inventoryAnalytics.retail)}
                    </span>
                    <span className="text-[10px] text-slate-500">Margin {formatINR(inventoryAnalytics.retail - inventoryAnalytics.cost)}</span>
                  </div>
                  <div className="rounded-xl border border-rose-200/70 bg-rose-50/50 p-3.5">
                    <span className="text-[10px] font-medium uppercase tracking-wider text-rose-700 block">Out of Stock</span>
                    <span className="text-lg font-semibold text-rose-700 tabular-nums mt-1 block">
                      {inventoryAnalytics.outRows.length}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                  <div className="lg:col-span-5 rounded-xl border border-[#ECEEF2] p-4 space-y-3">
                    <h4 className="text-xs font-semibold text-[#16191E]">Stock Value by Category</h4>
                    <div className="relative w-full h-[220px]">
                      {inventoryAnalytics.cats.length > 0 ? (
                        <ChartCanvas type="doughnut" data={invCategoryChartData} options={caseMixDoughnutOptions} />
                      ) : (
                        <div className="h-full flex items-center justify-center text-xs text-slate-400 bg-slate-50/60 rounded-lg border border-dashed border-slate-200">
                          No category stock value data
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="lg:col-span-7 rounded-xl border border-[#ECEEF2] p-4 space-y-3">
                    <h4 className="text-xs font-semibold text-[#16191E]">Top 10 Medicines Issued (Units)</h4>
                    <div className="relative w-full h-[220px]">
                      {inventoryAnalytics.top.length > 0 ? (
                        <ChartCanvas type="bar" data={invTopDispensedChartData} options={horizontalBarOptions} showValues={true} />
                      ) : (
                        <div className="h-full flex items-center justify-center text-xs text-slate-400 bg-slate-50/60 rounded-lg border border-dashed border-slate-200">
                          No dispensing movements in this period
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <h4 className="text-xs font-semibold text-[#16191E]">
                      Slow or Dead Stock (no dispensing in {selectedPeriod} days)
                    </h4>
                    <InventoryExportActions
                      title="Slow or Dead Stock"
                      subtitle={`No dispensing in ${selectedPeriod} days • ${periodSubtitle}`}
                      filePrefix="dead-stock"
                      sheetName="Slow or Dead Stock"
                      rows={inventoryAnalytics.dead.map((r, i) => ({
                        '#': i + 1,
                        Medicine: r.name,
                        Category: r.category,
                        'In Stock': r.qty,
                      }))}
                      todayIST={todayIST}
                    />
                  </div>
                  {inventoryAnalytics.dead.length === 0 ? (
                    <p className="text-xs text-slate-400 py-5 text-center border-y border-slate-200/80">
                      Every stocked item moved in this period.
                    </p>
                  ) : (
                    <>
                      <div className="overflow-x-auto border-y border-slate-200/80">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="border-b border-slate-200/80 text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                              <th className="py-2 pr-3">Medicine</th>
                              <th className="py-2 px-3">Category</th>
                              <th className="py-2 pl-3 text-right">In Stock</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {pagedDeadStock.rows.map((r) => (
                              <tr key={r.id} className="hover:bg-slate-50/70">
                                <td className="py-2.5 pr-3 font-medium text-[#16191E]">{r.name}</td>
                                <td className="py-2.5 px-3 text-slate-500">{r.category}</td>
                                <td className="py-2.5 pl-3 text-right font-semibold tabular-nums">{r.qty}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <DoctorTablePagination
                        currentPage={pagedDeadStock.currentPage}
                        totalPages={pagedDeadStock.totalPages}
                        totalItems={inventoryAnalytics.dead.length}
                        startIndex={pagedDeadStock.startIndex}
                        endIndex={pagedDeadStock.endIndex}
                        itemName="items"
                        onPageChange={setDeadStockPage}
                      />
                    </>
                  )}
                </div>
              </div>
            )}

            {pharmacySubTab === 'expiry' && (
              <div className="space-y-5">
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="rounded-xl border border-rose-200/70 bg-rose-50/50 p-3.5">
                    <span className="text-[10px] font-medium uppercase tracking-wider text-rose-700 block">Expired, still on shelf</span>
                    <span className="text-lg font-semibold text-rose-700 tabular-nums mt-1 block">
                      {formatINR(inventoryAnalytics.exp.expired)}
                    </span>
                    <span className="text-[10px] text-rose-600">{inventoryAnalytics.exp.expiredN} batches</span>
                  </div>
                  <div className="rounded-xl border border-amber-200/70 bg-amber-50/50 p-3.5">
                    <span className="text-[10px] font-medium uppercase tracking-wider text-amber-700 block">Expiring in 30 days</span>
                    <span className="text-lg font-semibold text-amber-700 tabular-nums mt-1 block">
                      {formatINR(inventoryAnalytics.exp.d30)}
                    </span>
                  </div>
                  <div className="rounded-xl border border-[#ECEEF2] bg-slate-50/60 p-3.5">
                    <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400 block">Expiring in 60 days</span>
                    <span className="text-lg font-semibold text-[#16191E] tabular-nums mt-1 block">
                      {formatINR(inventoryAnalytics.exp.d60)}
                    </span>
                  </div>
                  <div className="rounded-xl border border-[#ECEEF2] bg-slate-50/60 p-3.5">
                    <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400 block">Expiring in 90 days</span>
                    <span className="text-lg font-semibold text-[#16191E] tabular-nums mt-1 block">
                      {formatINR(inventoryAnalytics.exp.d90)}
                    </span>
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <h4 className="text-xs font-semibold text-[#16191E]">Batches to Clear First (earliest expiry first)</h4>
                    <InventoryExportActions
                      title="Expiring & Expired Batches"
                      subtitle={`Earliest expiry first • ${periodSubtitle}`}
                      filePrefix="expiry-batches"
                      sheetName="Expiry Batches"
                      rows={inventoryAnalytics.expiryList.map((r, i) => ({
                        '#': i + 1,
                        Medicine: r.medicine,
                        Batch: r.batch,
                        Expiry: r.expiry,
                        Qty: r.qty,
                        Value: formatINR(r.value),
                        Status: r.status,
                      }))}
                      todayIST={todayIST}
                    />
                  </div>
                  {inventoryAnalytics.expiryList.length === 0 ? (
                    <p className="text-xs text-slate-400 py-5 text-center border-y border-slate-200/80">
                      No batches expiring within 90 days.
                    </p>
                  ) : (
                    <>
                      <div className="overflow-x-auto border-y border-slate-200/80">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="border-b border-slate-200/80 text-[10px] font-semibold text-slate-400 uppercase tracking-wider whitespace-nowrap">
                              <th className="py-2 pr-3">Medicine</th>
                              <th className="py-2 px-3">Batch</th>
                              <th className="py-2 px-3">Expiry</th>
                              <th className="py-2 px-3 text-right">Qty</th>
                              <th className="py-2 px-3 text-right">Value</th>
                              <th className="py-2 pl-3 text-right">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {pagedExpiryList.rows.map((r, i) => (
                              <tr key={`${r.batch}-${i}`} className="hover:bg-slate-50/70">
                                <td className="py-2.5 pr-3 font-medium text-[#16191E]">{r.medicine}</td>
                                <td className="py-2.5 px-3 text-slate-500 tabular-nums">{r.batch}</td>
                                <td className="py-2.5 px-3 text-slate-600 tabular-nums">{r.expiry}</td>
                                <td className="py-2.5 px-3 text-right font-medium tabular-nums">{r.qty}</td>
                                <td className="py-2.5 px-3 text-right font-semibold tabular-nums">{formatINR(r.value)}</td>
                                <td className="py-2.5 pl-3 text-right">
                                  <span
                                    className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-medium border ${
                                      r.status === 'Expired'
                                        ? 'bg-rose-50 text-rose-700 border-rose-200/70'
                                        : 'bg-amber-50 text-amber-700 border-amber-200/70'
                                    }`}
                                  >
                                    {r.status}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <DoctorTablePagination
                        currentPage={pagedExpiryList.currentPage}
                        totalPages={pagedExpiryList.totalPages}
                        totalItems={inventoryAnalytics.expiryList.length}
                        startIndex={pagedExpiryList.startIndex}
                        endIndex={pagedExpiryList.endIndex}
                        itemName="batches"
                        onPageChange={setExpiryPage}
                      />
                    </>
                  )}
                </div>
              </div>
            )}

            {pharmacySubTab === 'movement' && (
              <div className="space-y-3">
                <h4 className="text-xs font-semibold text-[#16191E]">Stock In vs Out</h4>
                <div className="relative w-full h-[280px]">
                  {inventoryAnalytics.flow.length > 0 ? (
                    <ChartCanvas type="line" data={invMovementChartData} options={monthlyTrendChartOptions} />
                  ) : (
                    <div className="h-full flex items-center justify-center text-xs text-slate-400 bg-slate-50/60 rounded-xl border border-dashed border-slate-200">
                      No stock movement records in this period
                    </div>
                  )}
                </div>
              </div>
            )}

            {pharmacySubTab === 'purchases' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-6 rounded-xl border border-[#ECEEF2] p-4 space-y-3">
                  <h4 className="text-xs font-semibold text-[#16191E]">Purchase Spend by Month</h4>
                  <div className="relative w-full h-[240px]">
                    {inventoryAnalytics.spend.length > 0 ? (
                      <ChartCanvas type="bar" data={invSpendChartData} options={branchChartOptions} showValues={true} />
                    ) : (
                      <div className="h-full flex items-center justify-center text-xs text-slate-400 bg-slate-50/60 rounded-lg border border-dashed border-slate-200">
                        No purchase records in this period
                      </div>
                    )}
                  </div>
                </div>
                <div className="lg:col-span-6 rounded-xl border border-[#ECEEF2] p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-semibold text-[#16191E]">Spend per Supplier</h4>
                    <InventoryExportActions
                      title="Spend per Supplier"
                      subtitle={`Supplier purchase spend • ${periodSubtitle}`}
                      filePrefix="suppliers-spend"
                      sheetName="Supplier Spend"
                      rows={inventoryAnalytics.suppliers.map((s, i) => ({
                        '#': i + 1,
                        Supplier: s.name,
                        Spend: formatINR(s.amount),
                      }))}
                      todayIST={todayIST}
                    />
                  </div>
                  {inventoryAnalytics.suppliers.length === 0 ? (
                    <p className="text-xs text-slate-400 py-8 text-center">No purchases in this period.</p>
                  ) : (
                    <>
                      <div className="overflow-x-auto border-y border-slate-200/80">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="border-b border-slate-200/80 text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                              <th className="py-2 pr-3">Supplier</th>
                              <th className="py-2 pl-3 text-right">Spend</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {pagedSuppliers.rows.map((s) => (
                              <tr key={s.name} className="hover:bg-slate-50/70">
                                <td className="py-2.5 pr-3 font-medium text-[#16191E]">{s.name}</td>
                                <td className="py-2.5 pl-3 text-right font-semibold tabular-nums">{formatINR(s.amount)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <DoctorTablePagination
                        currentPage={pagedSuppliers.currentPage}
                        totalPages={pagedSuppliers.totalPages}
                        totalItems={inventoryAnalytics.suppliers.length}
                        startIndex={pagedSuppliers.startIndex}
                        endIndex={pagedSuppliers.endIndex}
                        itemName="suppliers"
                        onPageChange={setSupplierPage}
                      />
                    </>
                  )}
                </div>
              </div>
            )}

            {pharmacySubTab === 'reorder' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <h4 className="text-xs font-semibold text-[#16191E]">Reorder List</h4>
                  <InventoryExportActions
                    title="Pharmacy Reorder List"
                    subtitle={`Low stock & <=14 days remaining • ${periodSubtitle}`}
                    filePrefix="reorder-list"
                    sheetName="Reorder List"
                    rows={inventoryAnalytics.reorder.map((r, i) => ({
                      '#': i + 1,
                      Medicine: r.name,
                      'In Stock': r.qty,
                      Minimum: r.min,
                      'Days Left': r.daysLeft ?? 'n/a',
                      'Suggested Order (30 days)': r.suggest,
                    }))}
                    todayIST={todayIST}
                  />
                </div>
                {inventoryAnalytics.reorder.length === 0 ? (
                  <p className="text-xs text-slate-400 py-6 text-center border-y border-slate-200/80">
                    Nothing needs reordering.
                  </p>
                ) : (
                  <>
                    <div className="overflow-x-auto border-y border-slate-200/80">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-slate-200/80 text-[10px] font-semibold text-slate-400 uppercase tracking-wider whitespace-nowrap">
                            <th className="py-2 pr-3">Medicine</th>
                            <th className="py-2 px-3 text-right">In Stock</th>
                            <th className="py-2 px-3 text-right">Minimum</th>
                            <th className="py-2 px-3 text-right">Days Left</th>
                            <th className="py-2 pl-3 text-right">Suggested Order (30 days)</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {pagedReorder.rows.map((r) => (
                            <tr key={r.id} className="hover:bg-slate-50/70">
                              <td className="py-2.5 pr-3 font-medium text-[#16191E]">{r.name}</td>
                              <td className="py-2.5 px-3 text-right font-semibold tabular-nums">{r.qty}</td>
                              <td className="py-2.5 px-3 text-right text-slate-600 tabular-nums">{r.min}</td>
                              <td className="py-2.5 px-3 text-right text-amber-700 font-medium tabular-nums">
                                {r.daysLeft ?? 'n/a'}
                              </td>
                              <td className="py-2.5 pl-3 text-right font-semibold text-[#2563EB] tabular-nums">
                                {r.suggest}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <DoctorTablePagination
                      currentPage={pagedReorder.currentPage}
                      totalPages={pagedReorder.totalPages}
                      totalItems={inventoryAnalytics.reorder.length}
                      startIndex={pagedReorder.startIndex}
                      endIndex={pagedReorder.endIndex}
                      itemName="items"
                      onPageChange={setReorderPage}
                    />
                  </>
                )}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6">
            <div className="lg:col-span-6 bg-white rounded-2xl p-6 sm:p-7 border border-[#ECEEF2] shadow-2xs flex flex-col justify-between min-w-0">
              <div className="flex items-start justify-between gap-3 mb-5">
                <div>
                  <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400 block">
                    Patient Case Overview
                  </span>
                  <h3 className="mt-1 text-base font-semibold text-[#16191E]">
                    Common Illnesses (Diagnosis Overview)
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Clinical Case Overview ({periodSubtitle}).
                  </p>
                </div>
                <div className="w-10 h-10 rounded-full border border-blue-100 bg-blue-50 flex items-center justify-center text-[#2563EB] flex-shrink-0">
                  <Activity className="w-4 h-4" />
                </div>
              </div>

              {clinicalAndPharmacy.caseMix.length > 0 ? (
                <div className="space-y-5">
                  <div className="relative w-full h-[220px]">
                    <ChartCanvas type="doughnut" data={caseMixDoughnutData} options={caseMixDoughnutOptions} />
                  </div>
                  <ul className="divide-y divide-slate-200/80 border-y border-slate-200/80">
                    {clinicalAndPharmacy.caseMix.map((c, idx) => (
                      <li key={c.label} className="py-3 flex items-center justify-between gap-3 text-xs">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="text-[11px] font-medium text-slate-400 tabular-nums">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          <span className="font-medium text-slate-700 truncate">{c.label}</span>
                        </div>
                        <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-[#16191E] tabular-nums">
                          {c.count.toLocaleString('en-IN')} visits
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <div className="h-[260px] flex flex-col items-center justify-center text-center bg-slate-50/70 rounded-xl border border-dashed border-slate-200 p-6">
                  <Activity className="w-8 h-8 text-slate-300 mb-2" />
                  <p className="text-xs font-medium text-slate-600">No diagnosis case notes in this period</p>
                  <p className="text-[11px] text-slate-400 mt-1 max-w-xs">
                    Completed consultations with clinical notes will automatically classify the clinic case mix.
                  </p>
                </div>
              )}
            </div>

            <div className="lg:col-span-6 bg-white rounded-2xl p-6 sm:p-7 border border-[#ECEEF2] shadow-2xs flex flex-col justify-between min-w-0">
              <div className="flex items-start justify-between gap-3 mb-5">
                <div>
                  <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400 block">
                    Leading Medicines
                  </span>
                  <h3 className="mt-1 text-base font-semibold text-[#16191E]">
                    Most Sold Medicines (Units)
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Fast-Moving Medicines ({periodSubtitle}).
                  </p>
                </div>
                <div className="w-10 h-10 rounded-full border border-blue-100 bg-blue-50 flex items-center justify-center text-[#2563EB] flex-shrink-0">
                  <Pill className="w-4 h-4" />
                </div>
              </div>

              <div className="relative w-full h-[280px] sm:h-[320px]">
                {clinicalAndPharmacy.fastMoving.length > 0 ? (
                  <ChartCanvas type="bar" data={fastMoleculesChartData} options={horizontalBarOptions} showValues={true} />
                ) : (
                  <div className="h-full flex flex-col items-center justify-center text-center bg-slate-50/70 rounded-xl border border-dashed border-slate-200 p-6">
                    <Pill className="w-8 h-8 text-slate-300 mb-2" />
                    <p className="text-xs font-medium text-slate-600">No dispensed medication units yet</p>
                    <p className="text-[11px] text-slate-400 mt-1 max-w-xs">
                      Fast-moving molecules appear once prescriptions or pharmacy stock movements are recorded.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </>
      )}

      {activeTab === 'queue' && (
        <>
          <motion.div
            variants={staggerContainer}
            initial="hidden"
            animate="visible"
            className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5"
          >
            <motion.div
              variants={fadeScale}
              className="bg-white rounded-2xl p-5 sm:p-6 border border-[#ECEEF2] shadow-2xs flex items-center justify-between min-w-0"
            >
              <div className="min-w-0 pr-3">
                <span className="text-[11px] font-medium text-slate-400 uppercase tracking-wider block mb-1">
                  Missed Appointments
                </span>
                <span className="text-xl sm:text-2xl font-semibold text-[#16191E] tabular-nums block">
                  {queueMetrics.noShowRate.toFixed(1)}%
                </span>
                <p className="text-xs text-slate-500 mt-1.5">
                  {queueMetrics.noShows.toLocaleString('en-IN')} of {queueMetrics.totalBookings.toLocaleString('en-IN')} bookings
                </p>
              </div>
              <div className="w-10 h-10 rounded-full border border-amber-100 bg-amber-50 text-amber-600 flex items-center justify-center flex-shrink-0">
                <UserX className="w-4 h-4 stroke-[1.9]" />
              </div>
            </motion.div>

            <motion.div
              variants={fadeScale}
              className="bg-white rounded-2xl p-5 sm:p-6 border border-[#ECEEF2] shadow-2xs flex items-center justify-between min-w-0"
            >
              <div className="min-w-0 pr-3">
                <span className="text-[11px] font-medium text-slate-400 uppercase tracking-wider block mb-1">
                  Cancelled Appointments
                </span>
                <span className="text-xl sm:text-2xl font-semibold text-rose-600 tabular-nums block">
                  {queueMetrics.cancelRate.toFixed(1)}%
                </span>
                <p className="text-xs text-slate-500 mt-1.5">
                  {queueMetrics.cancellations.toLocaleString('en-IN')} cancelled bookings
                </p>
              </div>
              <div className="w-10 h-10 rounded-full border border-rose-100 bg-rose-50 text-rose-600 flex items-center justify-center flex-shrink-0">
                <CalendarX className="w-4 h-4 stroke-[1.9]" />
              </div>
            </motion.div>

            <motion.div
              variants={fadeScale}
              className="bg-white rounded-2xl p-5 sm:p-6 border border-[#ECEEF2] shadow-2xs flex items-center justify-between min-w-0"
            >
              <div className="min-w-0 pr-3">
                <span className="text-[11px] font-medium text-slate-400 uppercase tracking-wider block mb-1">
                  Late Patients
                </span>
                <span className="text-xl sm:text-2xl font-semibold text-[#16191E] tabular-nums block">
                  {queueMetrics.lateRate.toFixed(1)}%
                </span>
                <p className="text-xs text-slate-500 mt-1.5">
                  {queueMetrics.lateArrivedCount} late of {queueMetrics.arrivedCount} attended
                </p>
              </div>
              <div className="w-10 h-10 rounded-full border border-blue-100 bg-blue-50 text-[#2563EB] flex items-center justify-center flex-shrink-0">
                <Clock className="w-4 h-4 stroke-[1.9]" />
              </div>
            </motion.div>
          </motion.div>

          <div className="bg-white rounded-2xl p-6 sm:p-7 border border-[#ECEEF2] shadow-2xs space-y-5">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400 block">
                  Queue Status • {periodSubtitle}
                </span>
                <h3 className="mt-1 text-base font-semibold text-[#16191E]">
                  Live Queue &amp; Appointment Status
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Waiting, in progress, completed, and cancelled breakdown.
                </p>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                {(queueMetrics.todayWaiting > 0 || queueMetrics.todayInProgress > 0) && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-medium bg-blue-50 text-[#2563EB] border border-blue-200/80">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#2563EB] animate-pulse" aria-hidden="true" />
                    {queueMetrics.todayWaiting} waiting • {queueMetrics.todayInProgress} in progress today
                  </span>
                )}
                <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-[11px] font-medium text-slate-600">
                  {queueMetrics.totalBookings.toLocaleString('en-IN')} total
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
              <div className="lg:col-span-5 grid grid-cols-2 gap-3">
                {queueMetrics.statusBreakdown.map((item) => (
                  <div
                    key={item.label}
                    className="rounded-xl border border-[#ECEEF2] bg-slate-50/60 p-3.5 flex flex-col justify-between gap-1.5 min-w-0"
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 truncate">
                        <span
                          className="w-2 h-2 rounded-full flex-shrink-0"
                          style={{ backgroundColor: item.color }}
                          aria-hidden="true"
                        />
                        {item.label}
                      </span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium border ${item.badgeClass}`}>
                        {item.pct.toFixed(1)}%
                      </span>
                    </div>
                    <div className="text-xl font-semibold text-[#16191E] tabular-nums">
                      {item.count.toLocaleString('en-IN')}
                    </div>
                    <p className="text-[11px] text-slate-500 truncate">{item.note}</p>
                  </div>
                ))}
              </div>

              <div className="lg:col-span-7 relative w-full h-[185px]">
                {queueMetrics.totalBookings > 0 ? (
                  <ChartCanvas
                    type="bar"
                    data={queueStatusChartData}
                    options={horizontalBarOptions}
                    showValues={true}
                  />
                ) : (
                  <div className="h-full flex flex-col items-center justify-center text-center bg-slate-50/70 rounded-xl border border-dashed border-slate-200 p-6">
                    <Activity className="w-8 h-8 text-slate-300 mb-2" />
                    <p className="text-xs font-medium text-slate-600">No queue or booking records in this period</p>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6">
            <div className="lg:col-span-6 bg-white rounded-2xl p-6 sm:p-7 border border-[#ECEEF2] shadow-2xs flex flex-col justify-between min-w-0">
              <div className="flex items-start justify-between gap-3 mb-5">
                <div>
                  <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400 block">
                    Cancellations
                  </span>
                  <h3 className="mt-1 text-base font-semibold text-[#16191E]">
                    Cancellation Reasons
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Reasons logged for cancelled bookings ({periodSubtitle}).
                  </p>
                </div>
                <div className="w-10 h-10 rounded-full border border-rose-100 bg-rose-50 flex items-center justify-center text-rose-600 flex-shrink-0">
                  <CalendarX className="w-4 h-4" />
                </div>
              </div>

              {queueMetrics.reasons.length > 0 ? (
                <div className="space-y-4 flex-1 flex flex-col justify-between">
                  <div className="relative w-full h-[170px]">
                    <ChartCanvas
                      type="bar"
                      data={cancelReasonsChartData}
                      options={cancelReasonsBarOptions}
                      showValues={true}
                    />
                  </div>
                  <div className="overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden border-t border-slate-200/80 pt-1">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200/80 text-[10px] font-semibold text-slate-400 uppercase tracking-wider whitespace-nowrap">
                          <th className="py-2 pr-2">Reason</th>
                          <th className="py-2 px-2 text-right">Cancelled</th>
                          <th className="py-2 pl-2 text-right">Share</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs">
                        {queueMetrics.reasons.map((r, idx) => {
                          const totalReasons = queueMetrics.reasons.reduce((s, item) => s + item.count, 0);
                          const pct = totalReasons > 0 ? ((r.count / totalReasons) * 100).toFixed(1) : '0.0';
                          return (
                            <tr key={r.label} className="hover:bg-slate-50/80 transition-colors whitespace-nowrap">
                              <td className="py-2.5 pr-2 font-medium text-slate-700">
                                <div className="flex items-center gap-2 min-w-0">
                                  <span
                                    className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                                    style={{ backgroundColor: CANCEL_PALETTE[idx % CANCEL_PALETTE.length] }}
                                    aria-hidden="true"
                                  />
                                  <span className="truncate max-w-[220px]" title={r.label}>
                                    {r.label}
                                  </span>
                                </div>
                              </td>
                              <td className="py-2.5 px-2 text-right font-semibold text-[#16191E] tabular-nums">
                                {r.count.toLocaleString('en-IN')}
                              </td>
                              <td className="py-2.5 pl-2 text-right font-medium text-rose-600 tabular-nums">
                                {pct}%
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : (
                <div className="h-[250px] flex flex-col items-center justify-center text-center bg-slate-50/70 rounded-xl border border-dashed border-slate-200 p-6">
                  <CalendarX className="w-8 h-8 text-slate-300 mb-2" />
                  <p className="text-xs font-medium text-slate-600">No cancellations recorded in this period</p>
                </div>
              )}
            </div>

            <div className="lg:col-span-6 bg-white rounded-2xl p-6 sm:p-7 border border-[#ECEEF2] shadow-2xs flex flex-col justify-between min-w-0 space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400 block">
                    WhatsApp Bookings
                  </span>
                  <h3 className="mt-1 text-base font-semibold text-[#16191E]">
                    WhatsApp Booking Conversion
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Links sent vs. completed bookings ({periodSubtitle}).
                  </p>
                </div>
                <div className="w-10 h-10 rounded-full border border-emerald-100 bg-emerald-50 flex items-center justify-center text-emerald-600 flex-shrink-0">
                  <Link2 className="w-4 h-4" />
                </div>
              </div>

              {queueMetrics.linksSent > 0 ? (
                <>
                  <div className="relative w-full h-[180px]">
                    <ChartCanvas type="bar" data={waConversionChartData} options={horizontalBarOptions} showValues={true} />
                  </div>
                  <ul className="divide-y divide-slate-200/80 border-y border-slate-200/80 text-xs">
                    <li className="py-3 flex items-center justify-between">
                      <span className="font-medium text-slate-700">Links Sent</span>
                      <span className="font-semibold text-[#16191E] tabular-nums">
                        {queueMetrics.linksSent.toLocaleString('en-IN')}
                      </span>
                    </li>
                    <li className="py-3 flex items-center justify-between">
                      <span className="font-medium text-slate-700">Bookings Made</span>
                      <span className="font-semibold text-[#16191E] tabular-nums">
                        {queueMetrics.linkBookings.toLocaleString('en-IN')}
                      </span>
                    </li>
                    <li className="py-3 flex items-center justify-between">
                      <span className="font-medium text-slate-700">Conversion Rate</span>
                      <span className="rounded-full border border-emerald-200/70 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 tabular-nums">
                        {queueMetrics.waConversion.toFixed(1)}%
                      </span>
                    </li>
                  </ul>
                </>
              ) : (
                <div className="h-[250px] flex flex-col items-center justify-center text-center bg-slate-50/70 rounded-xl border border-dashed border-slate-200 p-6">
                  <Link2 className="w-8 h-8 text-slate-300 mb-2" />
                  <p className="text-xs font-medium text-slate-600">No WhatsApp booking link logs in this period</p>
                </div>
              )}
            </div>
          </div>

          <div className="bg-white rounded-2xl p-6 sm:p-7 border border-[#ECEEF2] shadow-2xs space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400 block">
                  Doctor Capacity • {periodSubtitle}
                </span>
                <h3 className="mt-1 text-base font-semibold text-[#16191E]">
                  Doctor Daily Quota Usage
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Daily bookings compared to each doctor&apos;s daily limit.
                </p>
              </div>
              <div className="w-10 h-10 rounded-full border border-blue-100 bg-blue-50 flex items-center justify-center text-[#2563EB] flex-shrink-0">
                <Gauge className="w-4 h-4" />
              </div>
            </div>

            {queueMetrics.quotaRows.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400 border-y border-slate-200/80">
                No active doctors configured to compute daily quota utilization.
              </div>
            ) : (
              <>
                <div className="relative w-full h-[230px]">
                  <ChartCanvas type="bar" data={doctorQuotaChartData} options={branchChartOptions} showValues={true} />
                </div>
                <div className="overflow-x-auto border-y border-slate-200/80">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200/80 text-[10px] font-semibold text-slate-400 uppercase tracking-wider whitespace-nowrap">
                        <th className="py-2.5 pr-2 w-8">#</th>
                        <th className="py-2.5 px-2">Doctor</th>
                        <th className="py-2.5 px-2 text-right">Daily Quota</th>
                        <th className="py-2.5 px-2 text-right">Avg / Day</th>
                        <th className="py-2.5 pl-2 text-right">Quota Used</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {pagedDoctorQuota.rows.map((q, idx) => (
                        <tr key={q.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-3.5 pr-2 text-xs font-medium text-slate-400 tabular-nums">
                            {String(pagedDoctorQuota.startIndex + idx).padStart(2, '0')}
                          </td>
                          <td className="py-3.5 px-2 text-sm font-medium text-[#16191E] whitespace-nowrap">
                            {q.name}
                          </td>
                          <td className="py-3.5 px-2 text-right font-medium text-slate-800 tabular-nums whitespace-nowrap">
                            {q.dailyQuota}
                          </td>
                          <td className="py-3.5 px-2 text-right font-medium text-slate-800 tabular-nums whitespace-nowrap">
                            {q.perDay.toFixed(1)}
                          </td>
                          <td className="py-3.5 pl-2 text-right whitespace-nowrap">
                            <span className="inline-block rounded-full border border-blue-200/70 bg-blue-50 px-3 py-0.5 text-[11px] font-medium text-[#2563EB] tabular-nums">
                              {q.usedPct.toFixed(1)}% Used
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <DoctorTablePagination
                  currentPage={pagedDoctorQuota.currentPage}
                  totalPages={pagedDoctorQuota.totalPages}
                  totalItems={queueMetrics.quotaRows.length}
                  startIndex={pagedDoctorQuota.startIndex}
                  endIndex={pagedDoctorQuota.endIndex}
                  itemName="doctors"
                  onPageChange={setDoctorQuotaPage}
                />
              </>
            )}
          </div>
        </>
      )}

      {activeTab === 'doctors' && (
        <>
          <div className="bg-white rounded-2xl p-6 sm:p-7 border border-[#ECEEF2] shadow-2xs space-y-5">
            <div className="flex items-end justify-between gap-3 flex-wrap">
              <div>
                <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400 block">
                  Physician Throughput • {periodSubtitle}
                </span>
                <h3 className="mt-1 text-base font-semibold text-[#16191E]">
                  Branch Distribution &amp; Time Workload
                </h3>
              </div>
              <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-[11px] font-medium text-slate-600">
                {doctorReport.summary.length} {doctorReport.summary.length === 1 ? 'Doctor' : 'Doctors'}
              </span>
            </div>

            {doctorReport.summary.length === 0 ? (
              <p className="py-8 border-y border-slate-200/80 text-center text-xs text-slate-400">
                No doctor activity found for the selected filters.
              </p>
            ) : (
              <>
                <div className="relative w-full h-[175px]">
                  <ChartCanvas
                    type="bar"
                    data={doctorPatientsBranchChartData}
                    options={doctorPatientsChartOptions}
                    showValues={true}
                  />
                </div>

                <div className="overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden border-t border-slate-200/80 pt-1">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200/80 text-[10px] font-semibold text-slate-400 uppercase tracking-wider whitespace-nowrap">
                        <th className="py-2.5 pr-2 w-8">#</th>
                        <th className="py-2.5 px-2">Doctor</th>
                        <th className="py-2.5 px-2 text-right">Consulted</th>
                        {doctorReport.branchNames.map((bn) => (
                          <th key={bn} title={bn} className="py-2.5 px-2 text-right">
                            <span className="inline-block max-w-[115px] truncate align-bottom">
                              {formatCompactBranchHeader(bn, doctorReport.branchNames)}
                            </span>
                          </th>
                        ))}
                        <th className="py-2.5 px-2 text-right">Total Time</th>
                        <th className="py-2.5 px-2 text-right">Avg / Patient</th>
                        <th className="py-2.5 pl-2 text-right">Leaves</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {pagedDoctorSummary.rows.map((d, idx) => (
                        <tr key={d.id} className="hover:bg-slate-50/80 transition-colors whitespace-nowrap">
                          <td className="py-3 pr-2 text-xs font-medium text-slate-400 tabular-nums">
                            {String(pagedDoctorSummary.startIndex + idx).padStart(2, '0')}
                          </td>
                          <td className="py-3 px-2 font-medium text-[#16191E]">
                            <div className="flex items-center gap-2.5">
                              <span
                                className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                                style={{ backgroundColor: d.color }}
                                aria-hidden="true"
                              />
                              <span>{d.name}</span>
                            </div>
                          </td>
                          <td className="py-3 px-2 text-right font-semibold text-slate-800 tabular-nums">
                            {d.consulted.toLocaleString('en-IN')}
                          </td>
                          {d.byBranch.map((cnt, bIdx) => (
                            <td key={`${d.id}-br-${bIdx}`} className="py-3 px-2 text-right text-slate-600 tabular-nums">
                              {cnt.toLocaleString('en-IN')}
                            </td>
                          ))}
                          <td className="py-3 px-2 text-right text-slate-600 tabular-nums">
                            {d.totalMins !== null ? formatHoursMins(d.totalMins) : 'N/A'}
                          </td>
                          <td className="py-3 px-2 text-right font-medium text-[#2563EB] tabular-nums">
                            {d.avgMins !== null ? `${d.avgMins.toFixed(1)} min` : 'N/A'}
                          </td>
                          <td className="py-3 pl-2 text-right font-medium text-amber-600 tabular-nums">
                            {d.leaveDays}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <DoctorTablePagination
                  currentPage={pagedDoctorSummary.currentPage}
                  totalPages={pagedDoctorSummary.totalPages}
                  totalItems={doctorReport.summary.length}
                  startIndex={pagedDoctorSummary.startIndex}
                  endIndex={pagedDoctorSummary.endIndex}
                  itemName="doctors"
                  onPageChange={setDoctorSummaryPage}
                />
              </>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6">
            <div className="lg:col-span-6 h-full bg-white rounded-2xl p-6 sm:p-7 border border-[#ECEEF2] shadow-2xs flex flex-col gap-4 min-w-0">
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400 block">
                      Daily Activity
                    </span>
                    <h3 className="mt-1 text-base font-semibold text-[#16191E]">
                      Appointment Overview
                    </h3>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <label className="flex items-center gap-1.5 bg-slate-50 border border-[#ECEEF2] rounded-full px-3 py-1 text-[11px] text-slate-600">
                      <Stethoscope className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                      <select
                        aria-label="Filter Appointment Overview by doctor"
                        value={overviewDoctorId}
                        onChange={(e) => {
                          setOverviewDoctorId(e.target.value);
                          setDoctorDailyPage(1);
                        }}
                        className="bg-transparent font-medium text-slate-800 focus:outline-hidden cursor-pointer max-w-[130px] text-[11px]"
                      >
                        <option value="">All Doctors</option>
                        {activeDoctors.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <input
                      type="date"
                      aria-label="Filter Appointment Overview by date"
                      value={overviewDateFilter}
                      max={todayIST}
                      onChange={(e) => {
                        setOverviewDateFilter(e.target.value);
                        setDoctorDailyPage(1);
                      }}
                      className="bg-slate-50 border border-[#ECEEF2] rounded-full px-3 py-1 font-medium text-slate-700 focus:outline-hidden cursor-pointer text-[11px]"
                    />
                    {overviewDateFilter && (
                      <button
                        type="button"
                        onClick={() => {
                          setOverviewDateFilter('');
                          setDoctorDailyPage(1);
                        }}
                        aria-label="Clear appointment overview date filter"
                        title="Show last 7 days"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-slate-200 bg-white hover:bg-[#2563EB] hover:text-white hover:border-[#2563EB] text-slate-600 text-[11px] font-medium transition-colors cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                        <span>7D</span>
                      </button>
                    )}
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                  <span>{overviewDateFilter ? `Showing ${overviewDateFilter}` : 'Last 7 Days'}</span>
                  <div className="flex items-center gap-3 text-slate-600 text-[11px] font-medium">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#2563EB]" aria-hidden="true" />
                      Booked
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#10B981]" aria-hidden="true" />
                      Consulted
                    </span>
                  </div>
                </div>
              </div>

              {doctorReport.dailyRows.length === 0 ? (
                <div className="flex-1 min-h-[220px] flex flex-col items-center justify-center text-center bg-slate-50/70 rounded-xl border border-dashed border-slate-200 p-6">
                  <BarChart3 className="w-8 h-8 text-slate-300 mb-2" />
                  <p className="text-xs font-medium text-slate-600">
                    {overviewDateFilter
                      ? `No appointment overview data for ${overviewDateFilter}.`
                      : 'No 7-day doctor data available.'}
                  </p>
                </div>
              ) : (
                <>
                  <div className="relative w-full h-[165px]">
                    <ChartCanvas
                      type="bar"
                      data={doctorBookedVsSeenChartData}
                      options={multiBarChartOptions}
                      showValues={true}
                    />
                  </div>
                  <ul className="divide-y divide-slate-200/80 border-y border-slate-200/80 flex-1">
                    {pagedDoctorDaily.rows.map((d) => (
                      <li
                        key={`${d.date}-${d.doctorId}`}
                        className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="w-2 h-2 rounded-full flex-shrink-0"
                            style={{ backgroundColor: d.color }}
                            aria-hidden="true"
                          />
                          <div className="min-w-0">
                            <span className="font-medium text-[#16191E] block truncate">{d.name}</span>
                            <span className="text-[11px] text-slate-400 tabular-nums">{d.date}</span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2.5 flex-shrink-0">
                          <span className="text-xs font-medium text-slate-700 tabular-nums">
                            {d.consulted}/{d.booked}
                          </span>
                          <span className="text-[11px] font-medium text-[#2563EB] tabular-nums">
                            {d.avgMins !== null ? `${d.avgMins.toFixed(1)}m` : '—'}
                          </span>
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-medium border ${
                              d.onLeave
                                ? 'bg-amber-50 text-amber-800 border-amber-200/70'
                                : 'bg-emerald-50 text-emerald-700 border-emerald-200/70'
                            }`}
                          >
                            {d.onLeave ? 'On Leave' : 'Working'}
                          </span>
                        </div>
                      </li>
                    ))}
                  </ul>

                  <DoctorTablePagination
                    currentPage={pagedDoctorDaily.currentPage}
                    totalPages={pagedDoctorDaily.totalPages}
                    totalItems={doctorReport.dailyRows.length}
                    startIndex={pagedDoctorDaily.startIndex}
                    endIndex={pagedDoctorDaily.endIndex}
                    itemName="entries"
                    onPageChange={setDoctorDailyPage}
                  />
                </>
              )}
            </div>

            <div className="lg:col-span-6 h-full bg-white rounded-2xl p-6 sm:p-7 border border-[#ECEEF2] shadow-2xs flex flex-col gap-4 min-w-0">
              <div className="flex items-end justify-between gap-2">
                <div>
                  <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400 block">
                    Leave Schedule
                  </span>
                  <h3 className="mt-1 text-base font-semibold text-[#16191E]">
                    Doctor Leave Days
                  </h3>
                </div>
                <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-[11px] font-medium text-slate-600">
                  {doctorReport.leaves.length} logs
                </span>
              </div>

              {doctorReport.leaves.length === 0 ? (
                <div className="flex-1 min-h-[180px] flex flex-col items-center justify-center text-center bg-slate-50/70 rounded-xl border border-dashed border-slate-200 p-5">
                  <Calendar className="w-7 h-7 text-slate-300 mb-2" />
                  <p className="text-xs font-medium text-slate-600">No doctor leave days recorded.</p>
                </div>
              ) : (
                <>
                  <ul className="divide-y divide-slate-200/80 border-y border-slate-200/80 flex-1">
                    {pagedDoctorLeaves.rows.map((l, idx) => (
                      <li
                        key={`${l.dateKey}-${l.doctorId}-${l.type}-${pagedDoctorLeaves.startIndex + idx}`}
                        className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="w-2 h-2 rounded-full flex-shrink-0"
                            style={{ backgroundColor: l.color }}
                            aria-hidden="true"
                          />
                          <div className="min-w-0">
                            <span className="font-medium text-[#16191E] block truncate">{l.doctorName}</span>
                            <span className="text-[11px] text-slate-400 tabular-nums">
                              {l.dateKey} • {l.type}
                            </span>
                          </div>
                        </div>

                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-medium border ${
                            l.upcoming
                              ? 'bg-blue-50 text-[#2563EB] border-blue-200/70'
                              : 'bg-slate-50 text-slate-600 border-slate-200'
                          }`}
                        >
                          {l.upcoming ? 'Upcoming' : 'Taken'}
                        </span>
                      </li>
                    ))}
                  </ul>

                  <DoctorTablePagination
                    currentPage={pagedDoctorLeaves.currentPage}
                    totalPages={pagedDoctorLeaves.totalPages}
                    totalItems={doctorReport.leaves.length}
                    startIndex={pagedDoctorLeaves.startIndex}
                    endIndex={pagedDoctorLeaves.endIndex}
                    itemName="logs"
                    onPageChange={setDoctorLeavesPage}
                  />
                </>
              )}
            </div>
          </div>
        </>
      )}

      {selectedPatientRecord && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setSelectedPatientRecord(null)}
        >
          <div
            className="bg-white rounded-2xl border border-[#ECEEF2] shadow-xl max-w-2xl w-full max-h-[85vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-slate-200/80 flex items-start justify-between gap-4">
              <div>
                <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 block">
                  Patient Overall Profile &amp; Visit History
                </span>
                <h4 className="text-base font-semibold text-[#16191E] mt-0.5">
                  {selectedPatientRecord.patientName || 'Walk-in Patient'}
                </h4>
                <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 mt-1">
                  <span className="inline-flex items-center gap-1">
                    <Phone className="w-3 h-3 text-slate-400" />
                    {selectedPatientRecord.phone || 'No phone'}
                  </span>
                  {selectedPatientRecord.patientAge && <span>• {selectedPatientRecord.patientAge} yrs</span>}
                  {selectedPatientRecord.patientGender && <span>• {selectedPatientRecord.patientGender}</span>}
                  <span>• {selectedPatientHistory.length} total visits</span>
                </div>
              </div>
              <div className="flex items-center gap-1.5 flex-wrap justify-end">
                <button
                  type="button"
                  onClick={() => void handleExportSinglePatientExcel(selectedPatientRecord)}
                  disabled={isExportingExcel}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-[11px] font-medium text-emerald-700 hover:bg-emerald-100/70 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Excel</span>
                </button>
                <button
                  type="button"
                  onClick={() => handlePrintSinglePatient(selectedPatientRecord)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-blue-200 bg-blue-50 text-[11px] font-medium text-[#2563EB] hover:bg-blue-100/70 transition-colors cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => handlePrintSinglePatient(selectedPatientRecord)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-[11px] font-medium text-slate-700 hover:bg-slate-50 hover:text-[#2563EB] transition-colors cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedPatientRecord(null)}
                  aria-label="Close patient details"
                  className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-6 overflow-y-auto space-y-3">
              {selectedPatientHistory.map((visit) => (
                <div
                  key={visit.id}
                  className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-4 space-y-2 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-semibold text-[#16191E] tabular-nums">
                      {visit.dateKey}
                      {visit.hour !== null ? ` • ${String(visit.hour).padStart(2, '0')}:00` : ''}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-medium border border-slate-200 bg-white text-slate-600">
                        {visit.channel === 'whatsapp' ? 'WhatsApp' : 'Walk-in'}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-medium border border-blue-200/70 bg-blue-50 text-[#2563EB]">
                        {visit.isNoShow && !visit.isCancelled ? 'No-Show' : visit.status}
                      </span>
                    </div>
                  </div>
                  <div className="text-slate-600">
                    <span className="font-medium text-slate-800">{visit.doctorName}</span> • {visit.branchName}
                  </div>
                  {visit.diagnosis && (
                    <div className="text-slate-700">
                      <span className="font-medium">Diagnosis:</span> {visit.diagnosis}
                    </div>
                  )}
                  {visit.clinicalNotes && (
                    <div className="text-slate-600">
                      <span className="font-medium text-slate-700">Clinical Notes:</span> {visit.clinicalNotes}
                    </div>
                  )}
                  {visit.nextVisitDate && (
                    <div className="text-[#2563EB]">
                      <span className="font-medium">Next Visit / Follow-Up:</span>{' '}
                      <span className="tabular-nums font-semibold">{visit.nextVisitDate}</span>
                    </div>
                  )}
                  {visit.cancellationReason && (
                    <div className="text-rose-600">
                      <span className="font-medium">Cancellation Reason:</span> {visit.cancellationReason}
                    </div>
                  )}
                  <div className="pt-1 border-t border-slate-200/70">
                    <span className="font-medium text-slate-700 block mb-1">Prescribed Medicines:</span>
                    {(visit.medications || []).length > 0 ? (
                      <ul className="space-y-1">
                        {(visit.medications || []).map((med, mIdx) => (
                          <li
                            key={`${visit.id}-med-${mIdx}`}
                            className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200/80 text-slate-700 font-medium"
                          >
                            {med}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <span className="text-slate-400">No medicines prescribed</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </motion.section>
  );
}

export default AnalyticsView;
 
