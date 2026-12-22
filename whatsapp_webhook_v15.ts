// ============================================================================
// GLIDEBAY HEALTHSYNC · MULTI-BRANCH WHATSAPP BOOKING BOT (V15 - COMPLETE)
//
// Preserves all V14 behavior:
//   - Meta Loop Killer: Always returns HTTP 200 (prevents 72-hour retry storms).
//   - Status Dropper: Exits immediately on delivery receipts ('sent', 'delivered', 'read').
//   - WebSockets Realtime: Inserts/updates trigger Supabase Realtime on frontend queues.
//   - Multi-Clinic & Multi-Branch Routing: Routes by metadata.phone_number_id.
//
// Added Features (Rows 4, 6, 9, 10, 11, 13, 15, 16, 17, 30, 31, 32, 33):
//   - Row 4: Quota check in direct-save fallback.
//   - Rows 6, 10: Leave, break_start/break_end, and buffer_mins in slot fallback.
//   - Row 9: Consultation fee shown in doctor selection.
//   - Row 11: Patient matching by BOTH phone AND full_name (family-safe).
//   - Row 13: Double-booking guard + automatic alternative slots on SLOT_TAKEN.
//   - Row 15: Prefilled /request link with secure token.
//   - Row 16: Landmark, map_link, and visiting_rules in greeting & confirmation.
//   - Row 17: Configurable keywords, messages, and reminder times from app_config.
//   - Row 30: Rescheduling alert + reason logging (action: "reschedule_alert").
//   - Row 31: Doctor delay alerts to all waiting patients (action: "delay_alert").
//   - Rows 32, 33: 24h/same-day appointment & next_visit_date follow-up reminders (action: "run_reminders").
//   - View Booking Pass: Appends ?appointmentId=<id> to open the pass card directly.
// ============================================================================

import { createClient } from "npm:@supabase/supabase-js@2";

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
);

const WA_TOKEN = Deno.env.get("WHATSAPP_TOKEN") ?? Deno.env.get("WA_TOKEN") ?? "";
const PHONE_ID = Deno.env.get("WHATSAPP_PHONE_ID") ?? Deno.env.get("PHONE_ID") ?? "";
const VERIFY_TOKEN = Deno.env.get("WHATSAPP_VERIFY_TOKEN") ?? "healthsync123";
const FALLBACK_BASE_URL = "https://healthsync-amber.vercel.app";
const DEFAULT_WELCOME_IMAGE_URL =
  "https://res.cloudinary.com/r5yf9v8s/image/upload/v1796622398/whatsapp_welcome_banner_1796622041798.jpg";
const DEFAULT_CONFIRMED_IMAGE_URL =
  "https://res.cloudinary.com/r5yf9v8s/image/upload/v1796623554/healthsync_whatsapp_confirmation_banner_1796623412604.jpg";
const DEFAULT_CANCELLED_IMAGE_URL =
  "https://res.cloudinary.com/r5yf9v8s/image/upload/v1796623566/healthsync_cancellation_banner_1796623417254.jpg";
const DEFAULT_TURN_ALERT_IMAGE_URL =
  "https://res.cloudinary.com/r5yf9v8s/image/upload/v1796625246/healthsync_whatsapp_alert_banner_1796625140091.jpg";

const recentConfirmations = new Map<string, number>();
const processedMessageIds = new Map<string, number>();

interface BranchContext {
  location_id: string;
  clinic_id: string;
  clinic_name: string;
  clinic_slug: string;
  branch_name: string;
  branch_code?: string;
  branch_slug?: string;
  booking_url: string;
  address?: string;
  landmark?: string;
  branch_phone?: string;
  map_link?: string;
  visiting_rules?: string;
  phone_number_id: string;
  access_token: string;
}

type Doctor = {
  id: string;
  full_name: string;
  specialization: string;
  consultation_fee?: number;
  daily_quota?: number;
};

interface AdvanceDateOption {
  offsetDays: number;
  dateStr: string;
  displayStr: string;
  label: string;
  isToday: boolean;
}

const MSG = {
  reset: (b: BranchContext) =>
    `Session cleared.\nSend *Hi* anytime to book at *${b.clinic_name}* (${b.branch_name}).`,

  welcome: (b: BranchContext) =>
    `Hello! 👋 Welcome to *${b.clinic_name}*.\n` +
    `📍 _${b.branch_name}_\n\n` +
    `We are happy to assist you with your appointment booking.\n\n` +
    `Let's get started! ✨`,

  askName: `May I know your full name?`,

  nameRetry: `Please enter a valid full name (at least 2 letters).`,

  agePrompt: (name: string) => {
    const firstName = name.trim().split(/\s+/)[0] || name;
    return `Thank you, ${firstName}! What is your age?`;
  },

  ageRetry: `Please enter a valid age between 1 and 120.`,

  genderPrompt: (_age: number) => `Please select your gender.`,

  genderRetry: `Please select *Male*, *Female*, or *Other*.`,

  noDoctors: (b: BranchContext) =>
    `No doctors are currently available at ${b.branch_name}.\n` +
    `Call ${b.branch_phone || "reception"} for assistance.`,

  doctorPrompt: (
    _b: BranchContext,
    _name: string,
    _ageDisplay: string,
    _gender: string,
    docs: Doctor[],
    currencySymbol = "₹"
  ) =>
    `Which doctor would you like to consult?\n\n` +
    docs
      .map(
        (d, i) =>
          `${i + 1}. *${d.full_name}*\n    _${d.specialization}_${d.consultation_fee ? ` · ${currencySymbol}${d.consultation_fee}` : ""}`
      )
      .join("\n\n"),

  doctorListBody: (_b: BranchContext) => `Which doctor would you like to consult?`,

  doctorRetry: (count: number) =>
    `Please reply with a valid number (1–${count}) or tap a doctor.`,

  doctorHeader: (_b: BranchContext, _d: Doctor) => ``,

  dateLines: (opts: AdvanceDateOption[]) =>
    opts
      .map((d, i) => `${i + 1}. *${d.label}*${d.offsetDays <= 1 ? ` (${d.displayStr})` : ""}`)
      .join("\n"),

  dateFooter: (count: number, maxDays: number) =>
    `Reply 1–${count} or tap below` +
    (maxDays > count ? ` (or *YYYY-MM-DD*).` : `.`),

  dateIntro: (_maxDays: number) => `Please select your preferred appointment date.\n\n`,

  dateRetryIntro: (_maxDays: number) =>
    `That date is unavailable. Please select your preferred appointment date.\n\n`,

  doctorOnLeave: (dateLabel: string, chosenDate: string, reason: string) =>
    `Doctor is on leave on ${dateLabel} (${chosenDate}).\n` +
    `Reason: ${reason}\n\n` +
    `Please select another appointment date, or send *Hi* to restart.`,

  noSlots: (doctor: string | undefined, b: BranchContext, dateLabel: string) =>
    `No slots available for ${doctor} on ${dateLabel} (${b.branch_name}).\n\n` +
    `Please select another appointment date, or send *Hi* to restart.`,

  slotMenu: (
    _doctor: string | undefined,
    _b: BranchContext,
    _dateLabel: string,
    _dateDisplay: string,
    slots: Array<{ time_str: string }>,
    _periodLabel?: string
  ) =>
    `Here are the available appointment slots for your selected date and preferred time.\n\n` +
    slots.map((s, i) => `${i + 1}. ${s.time_str}`).join("\n"),

  slotPeriodPrompt: (
    _doctor: string | undefined,
    _b: BranchContext,
    _dateLabel: string,
    _dateDisplay: string,
    periods: Array<{ key: string; label: string; count: number }>
  ) =>
    `What is your preferred consultation time?\n\n` +
    periods.map((p, i) => `${i + 1}. *${p.label}*`).join("\n"),

  slotPeriodRetry: (periods: Array<{ key: string; label: string; count: number }>) =>
    `Please choose your preferred consultation time:\n` +
    periods.map((p, i) => `${i + 1}. *${p.label}*`).join("\n"),

  slotTakenAlternatives: (slots: Array<{ time_str: string }>) =>
    `That slot was just booked. Here are the next available slots:\n\n` +
    slots.map((s, i) => `${i + 1}. ${s.time_str}`).join("\n"),

  slotRetry: `Please select a valid available time slot from the list.`,

  reviewSummary: (p: {
    patientName: string;
    age: number | null;
    gender: string | null;
    doctorName: string;
    appointmentDate: string;
    preferredTime: string;
    selectedSlot: string;
  }) =>
    `Please review your appointment details before confirming.\n\n` +
    `• *Patient Name:* ${p.patientName}\n` +
    `• *Age:* ${p.age ?? "-"}\n` +
    `• *Gender:* ${p.gender ?? "-"}\n` +
    `• *Doctor Name:* ${p.doctorName}\n` +
    `• *Appointment Date:* ${p.appointmentDate}\n` +
    `• *Preferred Time:* ${p.preferredTime}\n` +
    `• *Selected Time Slot:* ${p.selectedSlot}`,

  bookingCancelled:
    `Your booking has been cancelled.\nSend *Hi* anytime to start a new booking.`,

  sessionDoctorMissing: `Session expired. Send *Hi* to book again.`,
  detailsMissing: `Missing details. Send *Hi* to book again.`,

  bookingFailed: (reason?: string) =>
    `Booking failed: ${reason || "Slot unavailable."}\n` +
    `Send *Hi* to view latest slots.`,

  mediaNotSupported: `Text only please. Reply with a text message to continue.`,

  confirmationCaption: (p: {
    token: string;
    patient: string;
    age: unknown;
    gender: unknown;
    date: string;
    time: string;
    doctor?: string;
    clinic: string;
    branch: string;
    address?: string;
    landmark?: string;
    phone?: string;
    mapLink?: string;
    visitingRules?: string;
    url: string;
  }) =>
    `🎉 *Your appointment has been successfully booked!*\n\n` +
    `Thank you for choosing *${p.clinic}*.\n\n` +
    `🎫 *Queue Token:* *${p.token}*\n` +
    `👤 *Patient:* ${p.patient}\n` +
    `🩺 *Doctor:* ${p.doctor}\n` +
    `📅 *Date:* ${p.date}\n` +
    `⏰ *Confirmed Slot:* ${p.time}\n` +
    `🏥 *Clinic:* ${p.clinic} (${p.branch})` +
    (p.address ? `\n📍 ${p.address}` : "") +
    (p.phone ? `\n📞 ${p.phone}` : ""),

  confirmationText: (p: {
    token: string;
    patient: string;
    age: unknown;
    gender: unknown;
    date: string;
    time: string;
    doctor?: string;
    clinic: string;
    branch: string;
    address?: string;
    landmark?: string;
    phone?: string;
    mapLink?: string;
    url: string;
  }) =>
    `🎉 *Your appointment has been successfully booked!*\n\n` +
    `Thank you for choosing *${p.clinic}*.\n\n` +
    `🎫 *Queue Token:* *${p.token}*\n` +
    `👤 *Patient:* ${p.patient}\n` +
    `🩺 *Doctor:* ${p.doctor}\n` +
    `📅 *Date:* ${p.date}\n` +
    `⏰ *Confirmed Slot:* ${p.time}\n` +
    `🏥 *Clinic:* ${p.clinic} (${p.branch})` +
    (p.address ? `\n📍 ${p.address}` : "") +
    (p.phone ? `\n📞 ${p.phone}` : "") +
    `\n\n🔗 Booking Pass: ${p.url}`,
};

// ----------------------------------------------------------------------------
// 1. META WHATSAPP GRAPH API DISPATCH
// ----------------------------------------------------------------------------
async function wa(payload: object, branch?: Partial<BranchContext>) {
  const token = branch?.access_token || WA_TOKEN;
  const phoneId = branch?.phone_number_id || PHONE_ID;
  if (!token || !phoneId) return { ok: false, error: "Missing WhatsApp credentials" };

  try {
    const res = await fetch(`https://graph.facebook.com/v21.0/${phoneId}/messages`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ messaging_product: "whatsapp", ...payload }),
    });
    const resData = await res.json();
    return { ok: res.ok, data: resData };
  } catch (err: any) {
    return { ok: false, error: err.message };
  }
}

const sendText = (to: string, body: string, branch?: Partial<BranchContext>) =>
  wa({ to, type: "text", text: { body, preview_url: true } }, branch);

const markReadAndTyping = (messageId: string, branch?: Partial<BranchContext>) =>
  wa(
    {
      status: "read",
      message_id: messageId,
      typing_indicator: { type: "text" },
    },
    branch
  );

const sendImage = (to: string, imageUrl: string, caption: string, branch?: Partial<BranchContext>) =>
  wa({ to, type: "image", image: { link: imageUrl, caption } }, branch);

const sendImageCtaUrl = (
  to: string,
  imageUrl: string,
  bodyText: string,
  footerText: string,
  buttonLabel: string,
  targetUrl: string,
  branch?: Partial<BranchContext>
) =>
  wa(
    {
      to,
      type: "interactive",
      interactive: {
        type: "cta_url",
        header: {
          type: "image",
          image: { link: imageUrl },
        },
        body: { text: bodyText },
        footer: { text: footerText.substring(0, 60) },
        action: {
          name: "cta_url",
          parameters: {
            display_text: buttonLabel.substring(0, 20),
            url: targetUrl,
          },
        },
      },
    },
    branch
  );

const sendButtons = (
  to: string,
  text: string,
  buttons: Array<{ id: string; title: string }>,
  branch?: Partial<BranchContext>
) =>
  wa(
    {
      to,
      type: "interactive",
      interactive: {
        type: "button",
        body: { text },
        action: {
          buttons: buttons.slice(0, 3).map((b) => ({
            type: "reply",
            reply: { id: b.id, title: b.title.substring(0, 20) },
          })),
        },
      },
    },
    branch
  );

const sendList = (
  to: string,
  headerText: string,
  bodyText: string,
  buttonTitle: string,
  sectionTitle: string,
  rows: Array<{ id: string; title: string; description?: string }>,
  branch?: Partial<BranchContext>
) =>
  wa(
    {
      to,
      type: "interactive",
      interactive: {
        type: "list",
        header: { type: "text", text: headerText.substring(0, 60) },
        body: { text: bodyText },
        action: {
          button: buttonTitle.substring(0, 20),
          sections: [
            {
              title: sectionTitle.substring(0, 24),
              rows: rows.slice(0, 10).map((r) => ({
                id: r.id.substring(0, 200),
                title: r.title.substring(0, 24),
                description: r.description ? r.description.substring(0, 72) : undefined,
              })),
            },
          ],
        },
      },
    },
    branch
  );

// ----------------------------------------------------------------------------
// 2. SAFE BACKEND PERSISTENCE & HELPERS
// ----------------------------------------------------------------------------
function extractMissingColumn(errorMsg?: string): string | null {
  if (!errorMsg) return null;
  const pgrstMatch = errorMsg.match(/Could not find the '([^']+)' column/i);
  if (pgrstMatch?.[1]) return pgrstMatch[1];
  const pgQuotedMatch = errorMsg.match(/column "([^"]+)"(?: of relation "[^"]+")? does not exist/i);
  if (pgQuotedMatch?.[1]) return pgQuotedMatch[1];
  const pgUnquotedMatch = errorMsg.match(/column (?:[a-z0-9_]+\.)?([a-z0-9_]+) does not exist/i);
  return pgUnquotedMatch?.[1] ?? null;
}

async function logMessage(
  branch: Partial<BranchContext>,
  phoneWithPlus: string,
  sender: "patient" | "bot",
  senderName: string,
  messageText: string,
  rawPayload?: unknown,
  doctorId?: string | null
) {
  const fullRow: Record<string, unknown> = {
    clinic_id: branch.clinic_id || null,
    location_id: branch.location_id || null,
    branch_phone_number_id: branch.phone_number_id || PHONE_ID || null,
    doctor_id: doctorId || null,
    phone_number: phoneWithPlus,
    sender,
    sender_name: senderName,
    message_text: messageText,
    ...(rawPayload ? { raw_payload: rawPayload } : {}),
  };

  for (let attempt = 0; attempt < 4; attempt++) {
    const { error } = await supabase.from("whatsapp_messages").insert(fullRow);
    if (!error) return;
    const missingCol = extractMissingColumn(error.message);
    if (missingCol && missingCol in fullRow) {
      delete fullRow[missingCol];
      continue;
    }
    break;
  }

  await supabase.from("whatsapp_messages").insert({
    phone_number: phoneWithPlus,
    sender,
    sender_name: senderName,
    message_text: messageText,
  });
}

async function safeCreateSession(
  branch: BranchContext,
  phoneWithPlus: string,
  initialPayload: Record<string, unknown>
) {
  const payload: Record<string, unknown> = {
    clinic_id: branch.clinic_id,
    location_id: branch.location_id,
    phone_number: phoneWithPlus,
    ...initialPayload,
    updated_at: new Date().toISOString(),
  };

  for (let attempt = 0; attempt < 6; attempt++) {
    const { data, error } = await supabase.from("whatsapp_requests").insert(payload).select().maybeSingle();
    if (!error && data) return data;

    const missingCol = extractMissingColumn(error?.message);
    if (missingCol && missingCol in payload) {
      delete payload[missingCol];
      continue;
    }
    break;
  }

  const corePayload = {
    phone_number: phoneWithPlus,
    patient_name: initialPayload.patient_name ?? "Patient",
    booking_stage: initialPayload.booking_stage ?? "awaiting_name",
    status: initialPayload.status ?? "awaiting_name",
    message_text: initialPayload.message_text ?? "Hi",
  };
  const { data: fallbackData } = await supabase
    .from("whatsapp_requests")
    .insert(corePayload)
    .select()
    .maybeSingle();

  return fallbackData;
}

async function safeUpdateSession(sessionId: string | undefined, updates: Record<string, unknown>) {
  if (!sessionId) return;
  const payload: Record<string, unknown> = { ...updates, updated_at: new Date().toISOString() };

  for (let attempt = 0; attempt < 6; attempt++) {
    const { error } = await supabase.from("whatsapp_requests").update(payload).eq("id", sessionId);
    if (!error) return;

    const missingCol = extractMissingColumn(error.message);
    if (missingCol && missingCol in payload) {
      delete payload[missingCol];
      continue;
    }
    break;
  }

  const coreKeys = [
    "clinic_id", "location_id", "patient_name", "patient_age", "patient_gender",
    "doctor_id", "doctor_name", "booking_stage", "status", "preferred_date",
    "selected_slot", "slot_timestamp", "available_slots_cache", "message_text", "updated_at",
  ];
  const reduced: Record<string, unknown> = {};
  for (const k of coreKeys) {
    if (k in payload) reduced[k] = payload[k];
  }
  await supabase.from("whatsapp_requests").update(reduced).eq("id", sessionId);
}

async function getLatestSession(branch: BranchContext, phoneWithPlus: string, cleanDigits: string) {
  const [{ data: scopedSession }, { data: legacySession }] = await Promise.all([
    supabase
      .from("whatsapp_requests")
      .select("*")
      .eq("location_id", branch.location_id)
      .or(`phone_number.eq.${phoneWithPlus},phone_number.eq.${cleanDigits}`)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("whatsapp_requests")
      .select("*")
      .is("location_id", null)
      .or(`phone_number.eq.${phoneWithPlus},phone_number.eq.${cleanDigits}`)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  if (scopedSession && legacySession) {
    const scopedTime = new Date(scopedSession.created_at || 0).getTime();
    const legacyTime = new Date(legacySession.created_at || 0).getTime();
    return legacyTime > scopedTime ? legacySession : scopedSession;
  }
  return scopedSession || legacySession || null;
}

let cachedAppConfig: { data: Record<string, string>; expiresAt: number } | null = null;
const memCache = new Map<string, { v: unknown; exp: number }>();

async function cached<T>(key: string, ttlMs: number, fn: () => Promise<T>): Promise<T> {
  const hit = memCache.get(key);
  if (hit && hit.exp > Date.now()) return hit.v as T;
  const v = await fn();
  if (v !== null && v !== undefined) {
    memCache.set(key, { v, exp: Date.now() + ttlMs });
  }
  return v;
}

function runInBackground(task: Promise<unknown>) {
  const safeTask = task.catch((err) => console.error("Background task error:", err));
  const runtime = (globalThis as unknown as { EdgeRuntime?: { waitUntil?: (p: Promise<unknown>) => void } }).EdgeRuntime;
  if (runtime?.waitUntil) {
    runtime.waitUntil(safeTask);
  }
}

const logBg = (...args: Parameters<typeof logMessage>) => runInBackground(logMessage(...args));

async function getAppConfig(): Promise<Record<string, string>> {
  const now = Date.now();
  if (cachedAppConfig && now < cachedAppConfig.expiresAt) {
    return cachedAppConfig.data;
  }
  try {
    const { data } = await supabase.from("app_config").select("key, value");
    const config: Record<string, string> = {};
    for (const row of data || []) config[row.key] = row.value;
    cachedAppConfig = { data: config, expiresAt: now + 60_000 };
    return config;
  } catch {
    return cachedAppConfig?.data || {};
  }
}

function getISTDate(offsetDays = 0): { dateStr: string; displayStr: string; nowIST: Date } {
  const d = new Date(Date.now() + offsetDays * 86400000);
  const dateStr = d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const displayStr = d.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "Asia/Kolkata",
  });
  const nowIST = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Kolkata" }));
  return { dateStr, displayStr, nowIST };
}

function getAdvanceDateOptions(appConfig: Record<string, string>, locationId?: string): {
  maxDays: number;
  options: AdvanceDateOption[];
} {
  const rawMax =
    (locationId ? appConfig[`max_advance_booking_days::${locationId}`] : undefined) ||
    appConfig.max_advance_booking_days ||
    "7";
  const parsed = parseInt(rawMax, 10);
  const maxDays = Number.isFinite(parsed) && parsed > 0 ? parsed : 7;
  const displayCount = Math.min(maxDays, 10);

  const options: AdvanceDateOption[] = [];
  for (let i = 0; i < displayCount; i++) {
    const info = getISTDate(i);
    const label = i === 0 ? "Today" : i === 1 ? "Tomorrow" : info.displayStr;
    options.push({
      offsetDays: i,
      dateStr: info.dateStr,
      displayStr: info.displayStr,
      label,
      isToday: i === 0,
    });
  }
  return { maxDays, options };
}

function getSlotPeriod(scheduledTimeIso: string): "morning" | "afternoon" | "evening" {
  const istHourStr = new Date(scheduledTimeIso).toLocaleString("en-US", {
    hour: "numeric",
    hour12: false,
    timeZone: "Asia/Kolkata",
  });
  const hour = parseInt(istHourStr, 10);
  if (hour < 12) return "morning";
  if (hour < 16) return "afternoon";
  return "evening";
}

function getAvailablePeriods(
  slots: Array<{ scheduled_time: string }>
): Array<{ key: "morning" | "afternoon" | "evening"; label: string; count: number }> {
  const counts = { morning: 0, afternoon: 0, evening: 0 };
  for (const s of slots) {
    counts[getSlotPeriod(s.scheduled_time)]++;
  }
  const all: Array<{ key: "morning" | "afternoon" | "evening"; label: string; count: number }> = [
    { key: "morning", label: "Morning", count: counts.morning },
    { key: "afternoon", label: "Afternoon", count: counts.afternoon },
    { key: "evening", label: "Evening", count: counts.evening },
  ];
  return all.filter((p) => p.count > 0);
}

async function sendDateSelectionPrompt(
  to: string,
  branch: BranchContext,
  doctorHeader: string,
  maxDays: number,
  dateOptions: AdvanceDateOption[],
  isRetry = false
): Promise<string> {
  const intro = isRetry ? MSG.dateRetryIntro(maxDays) : `${doctorHeader}${MSG.dateIntro(maxDays)}`;
  const promptText = `${intro}${MSG.dateLines(dateOptions)}\n\n${MSG.dateFooter(dateOptions.length, maxDays)}`;

  let res: { ok?: boolean };
  if (dateOptions.length <= 3) {
    res = await sendButtons(
      to,
      promptText,
      dateOptions.map((d) => ({
        id: `date_${d.dateStr}`,
        title: d.label.substring(0, 20),
      })),
      branch
    );
  } else {
    res = await sendList(
      to,
      branch.clinic_name,
      promptText,
      "Select Date",
      `Next ${dateOptions.length} Days`,
      dateOptions.map((d) => ({
        id: `date_${d.dateStr}`,
        title: d.offsetDays <= 1 ? `${d.label} (${d.displayStr})` : d.displayStr,
        description: `Consultation on ${d.dateStr}`,
      })),
      branch
    );
  }

  if (!res?.ok) {
    await sendText(to, promptText, branch);
  }
  return promptText;
}

async function sendSlotListPage(
  to: string,
  branch: BranchContext,
  bodyText: string,
  sectionTitle: string,
  allSlots: Array<{ time_str: string; duration_mins: number }>,
  offset = 0
) {
  const remaining = allSlots.length - offset;
  const pageSize = remaining > 10 ? 9 : 10;
  const pageSlots = allSlots.slice(offset, offset + pageSize);

  const slotRows: Array<{ id: string; title: string; description?: string }> = pageSlots.map(
    (s, idx) => ({
      id: `slot_${offset + idx}`,
      title: s.time_str,
      description: `${s.duration_mins} mins consultation`,
    })
  );

  if (offset + pageSlots.length < allSlots.length) {
    const leftCount = allSlots.length - (offset + pageSlots.length);
    slotRows.push({
      id: `slot_page_${offset + pageSlots.length}`,
      title: `More Slots (${leftCount} left)`,
      description: "Tap to view next available times",
    });
  } else if (offset > 0 && slotRows.length < 10) {
    slotRows.push({
      id: `slot_page_${Math.max(0, offset - 9)}`,
      title: "⬅️ Earlier Slots",
      description: "Go back to previous times",
    });
  }

  const listRes = await sendList(
    to,
    branch.clinic_name,
    bodyText,
    "Select Slot",
    sectionTitle,
    slotRows,
    branch
  );
  if (!listRes?.ok) {
    await sendText(to, bodyText, branch);
  }
  return listRes;
}

// ----------------------------------------------------------------------------
// 3. CLINIC & BRANCH RESOLUTION
// ----------------------------------------------------------------------------
async function resolveBranchByLocationId(locationId: string): Promise<BranchContext | null> {
  const { data: loc } = await supabase
    .from("clinic_locations")
    .select("*")
    .eq("id", locationId)
    .maybeSingle();

  if (!loc) return null;

  let clinicName = loc.clinic_name || "Clinic";
  let clinicSlug = "";
  if (loc.clinic_id) {
    const { data: cRow } = await supabase
      .from("clinics")
      .select("name, slug")
      .eq("id", loc.clinic_id)
      .maybeSingle();
    if (cRow) {
      clinicName = cRow.name || clinicName;
      clinicSlug = cRow.slug || "";
    }
  }

  return {
    location_id: loc.id,
    clinic_id: loc.clinic_id,
    clinic_name: clinicName,
    clinic_slug: clinicSlug,
    branch_name: loc.branch_name,
    branch_code: loc.branch_code,
    branch_slug: loc.branch_slug,
    booking_url: loc.booking_url || "/booking",
    address: loc.address,
    landmark: loc.landmark,
    branch_phone: loc.phone,
    map_link: loc.map_link,
    visiting_rules: loc.visiting_rules,
    phone_number_id: loc.whatsapp_phone_number_id || PHONE_ID,
    access_token: loc.whatsapp_access_token || WA_TOKEN,
  };
}

async function resolveBranchFromRequest(
  reqUrl: URL,
  incomingPhoneId: string | null,
  displayPhoneNumber: string | null
): Promise<BranchContext | null> {
  const queryClinic = reqUrl.searchParams.get("clinic") || reqUrl.searchParams.get("clinic_slug");
  const queryBranch = reqUrl.searchParams.get("branch") || reqUrl.searchParams.get("branch_slug");

  const trySlugPair = async (cSlug: string, bSlug?: string | null): Promise<BranchContext | null> => {
    const { data: slugData } = await supabase.rpc("resolve_booking_portal_by_slug", {
      p_clinic_slug: cSlug,
      p_branch_slug: bSlug || null,
    });
    if (!slugData?.success || !slugData?.branch || !slugData?.clinic) return null;

    const { data: waCreds } = await supabase
      .from("clinic_locations")
      .select("whatsapp_phone_number_id, whatsapp_access_token, visiting_rules")
      .eq("id", slugData.branch.id)
      .maybeSingle();

    return {
      location_id: slugData.branch.id,
      clinic_id: slugData.clinic.id,
      clinic_name: slugData.clinic.name,
      clinic_slug: slugData.clinic.slug,
      branch_name: slugData.branch.branch_name,
      branch_code: slugData.branch.branch_code,
      branch_slug: slugData.branch.branch_slug,
      booking_url: slugData.branch.booking_url || `/${slugData.clinic.slug}/booking`,
      address: slugData.branch.address,
      landmark: slugData.branch.landmark,
      branch_phone: slugData.branch.phone,
      map_link: slugData.branch.map_link,
      visiting_rules: (waCreds as any)?.visiting_rules || undefined,
      phone_number_id: waCreds?.whatsapp_phone_number_id || incomingPhoneId || PHONE_ID,
      access_token: waCreds?.whatsapp_access_token || WA_TOKEN,
    };
  };

  if (queryClinic) {
    const match = await trySlugPair(queryClinic, queryBranch);
    if (match) return match;
  }

  if (queryBranch && !queryClinic) {
    const { data: locRow } = await supabase
      .from("clinic_locations")
      .select("*")
      .or(`id.eq.${queryBranch},branch_slug.eq.${queryBranch},branch_code.ilike.${queryBranch}`)
      .eq("is_active", true)
      .limit(1)
      .maybeSingle();

    if (locRow) {
      return await resolveBranchByLocationId(locRow.id);
    }
  }

  const rawParts = reqUrl.pathname.split("/").filter(Boolean);
  const cleanParts = ["webhook", "booking"].includes(rawParts[rawParts.length - 1]?.toLowerCase() || "")
    ? rawParts.slice(0, -1)
    : rawParts;
  if (cleanParts.length >= 2) {
    const match = await trySlugPair(cleanParts[cleanParts.length - 2], cleanParts[cleanParts.length - 1]);
    if (match) return match;
  }

  const { data: resolvedBranch, error: rpcErr } = await supabase.rpc("resolve_branch_by_whatsapp", {
    p_phone_number_id: incomingPhoneId,
    p_display_number: displayPhoneNumber,
  });

  if (!rpcErr && resolvedBranch?.success) {
    return {
      ...resolvedBranch,
      phone_number_id: resolvedBranch.phone_number_id || incomingPhoneId || PHONE_ID,
      access_token: resolvedBranch.access_token || WA_TOKEN,
    };
  }

  const { data: activeLocations } = await supabase
    .from("clinic_locations")
    .select("*")
    .eq("is_active", true)
    .order("is_primary", { ascending: false });

  const locs = activeLocations || [];
  if (locs.length === 0) return null;

  const onlyDigits = (val?: string | null) => String(val || "").replace(/[^0-9]/g, "");
  const cleanIncomingDisplay = onlyDigits(displayPhoneNumber);
  const last10Incoming = cleanIncomingDisplay.length >= 10 ? cleanIncomingDisplay.slice(-10) : "";

  const matchedLoc =
    (incomingPhoneId
      ? locs.find((l) => String(l.whatsapp_phone_number_id || "").trim() === incomingPhoneId.trim())
      : undefined) ||
    (cleanIncomingDisplay
      ? locs.find(
        (l) =>
          onlyDigits(l.whatsapp_display_number) === cleanIncomingDisplay ||
          onlyDigits(l.phone) === cleanIncomingDisplay
      )
      : undefined) ||
    (last10Incoming
      ? locs.find(
        (l) =>
          onlyDigits(l.whatsapp_display_number).slice(-10) === last10Incoming ||
          onlyDigits(l.phone).slice(-10) === last10Incoming
      )
      : undefined) ||
    locs[0];

  let resolvedClinicName = matchedLoc.clinic_name || "GlideBay HealthSync Clinic";
  let resolvedClinicSlug = "";
  if (matchedLoc.clinic_id) {
    const { data: cRow } = await supabase
      .from("clinics")
      .select("name, slug")
      .eq("id", matchedLoc.clinic_id)
      .maybeSingle();
    if (cRow) {
      resolvedClinicName = cRow.name || resolvedClinicName;
      resolvedClinicSlug = cRow.slug || "";
    }
  }

  return {
    location_id: matchedLoc.id,
    clinic_id: matchedLoc.clinic_id,
    clinic_name: resolvedClinicName,
    clinic_slug: resolvedClinicSlug,
    branch_name: matchedLoc.branch_name,
    branch_code: matchedLoc.branch_code,
    branch_slug: matchedLoc.branch_slug,
    booking_url:
      matchedLoc.booking_url ||
      (resolvedClinicSlug
        ? `/${resolvedClinicSlug}${matchedLoc.branch_slug ? `/${matchedLoc.branch_slug}` : ""}/booking`
        : "/booking"),
    address: matchedLoc.address,
    landmark: matchedLoc.landmark,
    branch_phone: matchedLoc.phone,
    map_link: matchedLoc.map_link,
    visiting_rules: matchedLoc.visiting_rules,
    phone_number_id: matchedLoc.whatsapp_phone_number_id || incomingPhoneId || PHONE_ID,
    access_token: matchedLoc.whatsapp_access_token || WA_TOKEN,
  };
}

// ----------------------------------------------------------------------------
// 4. BRANCH DOCTORS & SLOT COMPUTATION (Rows 6, 9, 10)
// ----------------------------------------------------------------------------
async function getBranchDoctors(branch: BranchContext): Promise<Doctor[]> {
  const { data: rpcRes, error: rpcErr } = await supabase.rpc("get_branch_doctors_for_slot", {
    p_location_id: branch.location_id,
    p_scheduled_time: null,
  });

  if (!rpcErr && rpcRes?.success && Array.isArray(rpcRes.doctors) && rpcRes.doctors.length > 0) {
    return rpcRes.doctors;
  }

  const { data: branchDocs } = await supabase
    .from("doctors")
    .select("id, full_name, specialization, consultation_fee, daily_quota")
    .eq("location_id", branch.location_id)
    .eq("is_active", true)
    .order("full_name", { ascending: true });

  if (branchDocs && branchDocs.length > 0) {
    return branchDocs.map((d) => ({
      id: d.id,
      full_name: d.full_name,
      specialization: d.specialization || "General Consultation",
      consultation_fee: d.consultation_fee ?? 500,
      daily_quota: d.daily_quota ?? 30,
    }));
  }

  if (branch.clinic_id) {
    const { data: clinicDocs } = await supabase
      .from("doctors")
      .select("id, full_name, specialization, consultation_fee, daily_quota")
      .eq("clinic_id", branch.clinic_id)
      .eq("is_active", true)
      .order("full_name", { ascending: true });

    if (clinicDocs && clinicDocs.length > 0) {
      return clinicDocs.map((d) => ({
        id: d.id,
        full_name: d.full_name,
        specialization: d.specialization || "General Consultation",
        consultation_fee: d.consultation_fee ?? 500,
        daily_quota: d.daily_quota ?? 30,
      }));
    }
  }

  return [];
}

async function fetchDoctorOpenSlots(
  doctorId: string,
  chosenDate: string,
  isToday: boolean,
  istInfo: { nowIST: Date },
  appConfig: Record<string, string>,
  locationId?: string
): Promise<{
  slots: Array<{ time_str: string; scheduled_time: string; duration_mins: number }>;
  isHoliday: boolean;
  holidayReason: string;
}> {
  let availableSlots: Array<{ time_str: string; scheduled_time: string; duration_mins: number }> = [];
  let isDoctorHoliday = false;
  let holidayReason = "";

  // Parse clinic_holidays (full-day & partial-day closures) from appConfig
  const parseTimeMins = (raw?: string | null): number | null => {
    if (!raw) return null;
    const s = String(raw).trim();
    const m12 = s.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)$/i);
    if (m12) {
      let h = parseInt(m12[1], 10);
      const m = parseInt(m12[2], 10);
      const mer = m12[3].toUpperCase();
      if (mer === "PM" && h < 12) h += 12;
      if (mer === "AM" && h === 12) h = 0;
      return h * 60 + m;
    }
    const m24 = s.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
    if (m24) return parseInt(m24[1], 10) * 60 + parseInt(m24[2], 10);
    return null;
  };
  let partialBlocks: Array<{ startMins: number; endMins: number }> = [];
  try {
    const rawH =
      (locationId ? appConfig[`clinic_holidays::${locationId}`] : undefined) ||
      appConfig.clinic_holidays;
    const parsedH = rawH ? (typeof rawH === "string" ? JSON.parse(rawH) : rawH) : [];
    if (Array.isArray(parsedH)) {
      const todayH = parsedH.filter((h: any) => h && h.date === chosenDate);
      const fullH = todayH.find((h: any) => String(h.type || "").toLowerCase() === "full-day");
      if (fullH) {
        return { slots: [], isHoliday: true, holidayReason: fullH.name || "Clinic Holiday" };
      }
      partialBlocks = todayH
        .filter((h: any) => String(h.type || "").toLowerCase() === "partial-day" && h.startTime && h.endTime)
        .map((h: any) => {
          const s = parseTimeMins(h.startTime);
          const e = parseTimeMins(h.endTime);
          return s !== null && e !== null && e > s ? { startMins: s, endMins: e } : null;
        })
        .filter((b): b is { startMins: number; endMins: number } => b !== null);
    }
  } catch {
    // ignore malformed clinic_holidays JSON
  }
  const isBlockedPartial = (timeLabel: string) => {
    if (partialBlocks.length === 0) return false;
    const m = parseTimeMins(timeLabel);
    return m !== null && partialBlocks.some((b) => m >= b.startMins && m < b.endMins);
  };

  try {
    const { data: rpcSlots, error: rpcErr } = await supabase.rpc("get_doctor_available_slots", {
      p_doctor_id: doctorId,
      p_date: chosenDate,
    });

    if (!rpcErr && rpcSlots?.is_holiday) {
      isDoctorHoliday = true;
      holidayReason = rpcSlots.reason || "Doctor is on leave / clinic holiday.";
    } else if (!rpcErr && rpcSlots?.slots && Array.isArray(rpcSlots.slots)) {
      const nowIST = istInfo.nowIST;
      for (const s of rpcSlots.slots) {
        const slotTime = new Date(s.scheduled_time);
        const slotIST = new Date(slotTime.toLocaleString("en-US", { timeZone: "Asia/Kolkata" }));
        const isFuture = !isToday || slotIST.getTime() > nowIST.getTime();
        if (!s.is_booked && isFuture && !isBlockedPartial(s.time_str)) {
          availableSlots.push({
            time_str: s.time_str,
            scheduled_time: s.scheduled_time,
            duration_mins: s.duration_mins || 15,
          });
        }
      }
    }
  } catch (rpcEx) {
    console.warn("get_doctor_available_slots RPC failed, computing from tables:", rpcEx);
  }

  if (!isDoctorHoliday && availableSlots.length === 0) {
    try {
      const { data: leaveRow } = await supabase
        .from("daily_schedules")
        .select("*")
        .eq("doctor_id", doctorId)
        .eq("date", chosenDate)
        .maybeSingle();

      if (leaveRow && (leaveRow.is_leave || leaveRow.is_holiday || leaveRow.is_available === false)) {
        return {
          slots: [],
          isHoliday: true,
          holidayReason: leaveRow.reason || "Doctor is on leave for this date.",
        };
      }
    } catch {
      // daily_schedules optional
    }

    const configSlotDuration = parseInt(appConfig.slot_duration_mins || "15", 10);
    const bufferMins = parseInt(appConfig.slot_buffer_mins || "0", 10);
    const configOpenTime = appConfig.clinic_open_time || "09:00:00";
    const configCloseTime = appConfig.clinic_close_time || "19:00:00";
    const dayOfWeek = new Date(`${chosenDate}T12:00:00+05:30`).getDay();

    const { data: schedData } = await supabase
      .from("doctor_schedules")
      .select("*")
      .eq("doctor_id", doctorId)
      .eq("day_of_week", dayOfWeek)
      .maybeSingle();

    const slotDuration = schedData?.slot_duration_mins || configSlotDuration;
    const stepMins = slotDuration + (Number.isFinite(bufferMins) && bufferMins > 0 ? bufferMins : 0);
    const startTimeStr = schedData?.start_time || configOpenTime;
    const endTimeStr = schedData?.end_time || configCloseTime;
    const breakStartStr: string | null = schedData?.break_start || appConfig.break_start_time || null;
    const breakEndStr: string | null = schedData?.break_end || appConfig.break_end_time || null;

    const { data: bookedAppts } = await supabase
      .from("appointments")
      .select("scheduled_time")
      .eq("doctor_id", doctorId)
      .gte("scheduled_time", `${chosenDate}T00:00:00+05:30`)
      .lte("scheduled_time", `${chosenDate}T23:59:59+05:30`)
      .not("status", "in", '("Cancelled","Reallocated")');

    const bookedSet = new Set(
      (bookedAppts || []).map((b) =>
        new Date(b.scheduled_time).toLocaleTimeString("en-US", {
          hour: "2-digit",
          minute: "2-digit",
          hour12: true,
          timeZone: "Asia/Kolkata",
        })
      )
    );

    const [startH, startM] = startTimeStr.split(":").map(Number);
    const [endH, endM] = endTimeStr.split(":").map(Number);
    let curH = startH;
    let curM = startM;
    const nowIST = istInfo.nowIST;

    while (curH < endH || (curH === endH && curM < endM)) {
      const hh = String(curH).padStart(2, "0");
      const mm = String(curM).padStart(2, "0");
      const curTimeStr = `${hh}:${mm}:00`;

      const inBreak =
        breakStartStr && breakEndStr && curTimeStr >= breakStartStr && curTimeStr < breakEndStr;

      if (!inBreak) {
        const slotIso = `${chosenDate}T${hh}:${mm}:00+05:30`;
        const slotDate = new Date(slotIso);

        const timeLabel = slotDate.toLocaleTimeString("en-US", {
          hour: "2-digit",
          minute: "2-digit",
          hour12: true,
          timeZone: "Asia/Kolkata",
        });

        const slotIST = new Date(slotDate.toLocaleString("en-US", { timeZone: "Asia/Kolkata" }));
        const isFuture = !isToday || slotIST.getTime() > nowIST.getTime();
        if (isFuture && !bookedSet.has(timeLabel) && !isBlockedPartial(timeLabel)) {
          availableSlots.push({
            time_str: timeLabel,
            scheduled_time: slotIso,
            duration_mins: slotDuration,
          });
        }
      }

      curM += stepMins;
      if (curM >= 60) {
        curH += Math.floor(curM / 60);
        curM = curM % 60;
      }
    }
  }

  return { slots: availableSlots, isHoliday: isDoctorHoliday, holidayReason };
}

// ----------------------------------------------------------------------------
// 5. ATOMIC BOOKING SAVER (Rows 4, 11, 13)
// ----------------------------------------------------------------------------
async function findExistingPatientByPhoneAndName(phoneWithPlus: string, fullName: string) {
  const cleanDigits = phoneWithPlus.replace(/[^0-9]/g, "");
  const last10 = cleanDigits.length >= 10 ? cleanDigits.slice(-10) : cleanDigits;
  const filters = [`phone_number.eq.${phoneWithPlus}`, `phone_number.eq.${cleanDigits}`];
  if (last10.length >= 10) {
    filters.push(`phone_number.ilike.%${last10}`);
  }

  const { data } = await supabase
    .from("patients")
    .select("id, full_name")
    .or(filters.join(","))
    .eq("is_active", true)
    .order("created_at", { ascending: true });

  const targetName = fullName.trim().toLowerCase();
  const match = (data || []).find((p) => (p.full_name || "").trim().toLowerCase() === targetName);
  return match?.id ?? null;
}

async function safePatientMutation(
  mode: "insert" | "update",
  payloadInput: Record<string, unknown>,
  patientId?: string
): Promise<{ id: string | null; error?: string }> {
  const payload = { ...payloadInput };
  for (let attempt = 0; attempt < 5; attempt++) {
    const query =
      mode === "update" && patientId
        ? supabase.from("patients").update(payload).eq("id", patientId).select("id").maybeSingle()
        : supabase.from("patients").insert(payload).select("id").maybeSingle();

    const { data, error } = await query;
    if (!error) return { id: data?.id ?? patientId ?? null };

    const missingCol = extractMissingColumn(error.message);
    if (missingCol && missingCol in payload) {
      delete payload[missingCol];
      continue;
    }
    return { id: null, error: error.message };
  }
  return { id: null, error: "Patient save exceeded column fallback retries" };
}

async function syncPatientProfile(params: {
  patientId?: string | null;
  phoneWithPlus: string;
  patientName: string;
  patientAge: number | null;
  patientGender: string | null;
}) {
  const targetId =
    params.patientId || (await findExistingPatientByPhoneAndName(params.phoneWithPlus, params.patientName));
  if (!targetId) return null;

  const updateFields: Record<string, unknown> = {
    full_name: params.patientName,
    is_active: true,
    updated_at: new Date().toISOString(),
  };
  if (params.patientAge !== null) updateFields.age = params.patientAge;
  if (params.patientGender) updateFields.gender = params.patientGender;

  await safePatientMutation("update", updateFields, targetId);
  return targetId;
}

async function saveWhatsAppAppointment(params: {
  branch: BranchContext;
  doctorId: string;
  doctorName: string;
  patientName: string;
  patientAge: number | null;
  patientGender: string | null;
  phoneWithPlus: string;
  scheduledTimeIso: string;
  assignedSlotLabel: string;
  sessionId?: string;
}) {
  const { data: rpcRes, error: rpcErr } = await supabase.rpc("confirm_whatsapp_booking", {
    p_doctor_id: params.doctorId,
    p_patient_name: params.patientName,
    p_phone_number: params.phoneWithPlus,
    p_scheduled_time: params.scheduledTimeIso,
    p_age: params.patientAge,
    p_gender: params.patientGender,
    p_priority: "Normal",
    p_request_id: params.sessionId || null,
    p_location_id: params.branch.location_id,
  });

  if (!rpcErr && rpcRes?.success) {
    runInBackground(
      syncPatientProfile({
        patientId: rpcRes.patient_id,
        phoneWithPlus: params.phoneWithPlus,
        patientName: params.patientName,
        patientAge: params.patientAge,
        patientGender: params.patientGender,
      })
    );
    return rpcRes;
  }

  if (!rpcErr && (rpcRes?.error_code === "SLOT_TAKEN" || rpcRes?.error_code === "QUOTA_FULL")) {
    return rpcRes;
  }

  const { data: existingAppt } = await supabase
    .from("appointments")
    .select("id")
    .eq("doctor_id", params.doctorId)
    .eq("scheduled_time", params.scheduledTimeIso)
    .not("status", "in", '("Cancelled","Reallocated")')
    .limit(1)
    .maybeSingle();

  if (existingAppt) {
    return { success: false, error_code: "SLOT_TAKEN", error_message: "This slot is already booked." };
  }

  const slotIstDate = new Date(params.scheduledTimeIso).toLocaleDateString("en-CA", {
    timeZone: "Asia/Kolkata",
  });

  const { count: todayBookedCount } = await supabase
    .from("appointments")
    .select("id", { count: "exact", head: true })
    .eq("doctor_id", params.doctorId)
    .gte("scheduled_time", `${slotIstDate}T00:00:00+05:30`)
    .lte("scheduled_time", `${slotIstDate}T23:59:59+05:30`)
    .not("status", "in", '("Cancelled","Reallocated")');

  const { data: docQuotaRow } = await supabase
    .from("doctors")
    .select("daily_quota")
    .eq("id", params.doctorId)
    .maybeSingle();

  const maxQuota = docQuotaRow?.daily_quota || 30;
  if ((todayBookedCount || 0) >= maxQuota) {
    return { success: false, error_code: "QUOTA_FULL", error_message: "Daily quota reached for this doctor." };
  }

  let patientId = await findExistingPatientByPhoneAndName(params.phoneWithPlus, params.patientName);

  if (patientId) {
    await syncPatientProfile({
      patientId,
      phoneWithPlus: params.phoneWithPlus,
      patientName: params.patientName,
      patientAge: params.patientAge,
      patientGender: params.patientGender,
    });
  } else {
    const cleanPhone = params.phoneWithPlus.replace(/[^0-9]/g, "");
    const ptRes = await safePatientMutation("insert", {
      full_name: params.patientName,
      phone_number: cleanPhone,
      phone: cleanPhone,
      age: params.patientAge,
      gender: params.patientGender || "Other",
      is_active: true,
    });

    if (!ptRes.id) {
      return { success: false, error_message: ptRes.error || "Failed to save patient record." };
    }
    patientId = ptRes.id;
  }

  let tokenNo = (todayBookedCount || 0) + 1;
  const { data: tokenCalc, error: tokenErr } = await supabase.rpc("calculate_fixed_slot_token", {
    p_scheduled_time: params.scheduledTimeIso,
    p_doctor_id: params.doctorId,
  });
  if (!tokenErr && typeof tokenCalc === "number" && tokenCalc > 0) {
    tokenNo = tokenCalc;
  }

  const apptPayload: Record<string, unknown> = {
    patient_id: patientId,
    doctor_id: params.doctorId,
    clinic_id: params.branch.clinic_id,
    location_id: params.branch.location_id,
    scheduled_time: params.scheduledTimeIso,
    status: "Waiting",
    visit_type: "WhatsApp Link",
    priority: "Normal",
    queue_token_no: tokenNo,
  };

  let newApptId: string | null = null;
  for (let attempt = 0; attempt < 6; attempt++) {
    const { data: newAppt, error: apptErr } = await supabase
      .from("appointments")
      .insert(apptPayload)
      .select("id")
      .single();

    if (!apptErr && newAppt?.id) {
      newApptId = newAppt.id;
      break;
    }

    if (apptErr?.code === "23505") {
      return { success: false, error_code: "SLOT_TAKEN", error_message: "This slot is already booked." };
    }

    const missingCol = extractMissingColumn(apptErr?.message);
    if (missingCol && missingCol in apptPayload) {
      delete apptPayload[missingCol];
      continue;
    }
    break;
  }

  if (!newApptId) {
    return { success: false, error_message: "Failed to save appointment record." };
  }

  return {
    success: true,
    appointment_id: newApptId,
    patient_id: patientId,
    doctor_name: params.doctorName,
    clinic_name: params.branch.clinic_name,
    branch_name: params.branch.branch_name,
    booking_url: params.branch.booking_url,
    assigned_slot: params.assignedSlotLabel,
    scheduled_time: params.scheduledTimeIso,
    queue_token_no: tokenNo,
    token_display: `P${String(tokenNo).padStart(3, "0")}`,
  };
}

// ----------------------------------------------------------------------------
// 6. OUTBOUND ALERTS & SCHEDULED REMINDERS (Rows 30, 31, 32, 33)
// ----------------------------------------------------------------------------
async function handleRescheduleAlert(body: any) {
  const { appointmentId, newScheduledTime, reason, locationId, fromTrigger } = body;
  if (!appointmentId || !newScheduledTime) {
    return { success: false, error: "appointmentId and newScheduledTime are required." };
  }

  const { data: appt } = await supabase
    .from("appointments")
    .select("*, patients(full_name, phone_number, phone), doctors(full_name)")
    .eq("id", appointmentId)
    .maybeSingle();

  if (!appt) return { success: false, error: "Appointment not found." };

  const branch = (await resolveBranchByLocationId(locationId || appt.location_id)) || undefined;

  if (!fromTrigger) {
    await supabase
      .from("appointments")
      .update({
        scheduled_time: newScheduledTime,
        reschedule_reason: reason || "Rescheduled by clinic desk",
        updated_at: new Date().toISOString(),
      })
      .eq("id", appointmentId);
  }

  const phone = appt.patients?.phone_number || appt.patients?.phone || "";
  const cleanDigitsRaw = String(phone).replace(/[^0-9]/g, "");
  if (cleanDigitsRaw.length < 10) return { success: true, sent: false, note: "No valid patient phone" };
  const cleanDigits = cleanDigitsRaw.length === 10 ? `91${cleanDigitsRaw}` : cleanDigitsRaw;

  const newTimeIst = new Date(newScheduledTime).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata",
  });

  const msg =
    `*Appointment Rescheduled*\n` +
    `Dear *${appt.patients?.full_name || "Patient"}*,\n\n` +
    `Your consultation with *${appt.doctors?.full_name || "Doctor"}* has been moved to *${newTimeIst}*.\n` +
    (reason ? `Reason: ${reason}\n` : "") +
    (branch ? `Branch: ${branch.branch_name}\n` : "") +
    `\nThank you.`;

  const res = await sendText(cleanDigits, msg, branch);
  logBg(branch || {}, `+${cleanDigits}`, "bot", branch?.branch_name || "HealthSync", msg, {
    type: "reschedule_alert",
    appointment_id: appointmentId,
    reason,
  });

  return { success: res.ok, sent: true };
}

async function handleDoctorDelayAlert(body: any) {
  const { doctorId, locationId, delayMinutes, reason } = body;
  const mins = Number(delayMinutes || 15);
  if (!doctorId) return { success: false, error: "doctorId is required." };

  const todayStr = getISTDate(0).dateStr;
  const branch = locationId ? (await resolveBranchByLocationId(locationId)) || undefined : undefined;

  let q = supabase
    .from("appointments")
    .select("id, scheduled_time, location_id, patients(full_name, phone_number, phone), doctors(full_name)")
    .eq("doctor_id", doctorId)
    .in("status", ["Waiting", "waiting"])
    .gte("scheduled_time", `${todayStr}T00:00:00+05:30`)
    .lte("scheduled_time", `${todayStr}T23:59:59+05:30`);

  if (locationId) q = q.eq("location_id", locationId);

  const { data: waitingList } = await q;
  let sentCount = 0;

  for (const appt of waitingList || []) {
    const phone = (appt as any).patients?.phone_number || (appt as any).patients?.phone || "";
    const cleanDigitsRaw = String(phone).replace(/[^0-9]/g, "");
    if (cleanDigitsRaw.length < 10) continue;
    const cleanDigits = cleanDigitsRaw.length === 10 ? `91${cleanDigitsRaw}` : cleanDigitsRaw;

    const shiftedTime = new Date(new Date(appt.scheduled_time).getTime() + mins * 60000);
    const newTimeLabel = shiftedTime.toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
      timeZone: "Asia/Kolkata",
    });

    const apptBranch = branch || (appt.location_id ? (await resolveBranchByLocationId(appt.location_id)) || undefined : undefined);

    const msg =
      `*Doctor Delay Update*\n` +
      `Dear *${(appt as any).patients?.full_name || "Patient"}*,\n\n` +
      `*${(appt as any).doctors?.full_name || "Doctor"}* is running approximately *${mins} minutes* behind schedule.\n` +
      `Estimated new consultation time: *${newTimeLabel}*\n` +
      (reason ? `Note: ${reason}\n` : "") +
      `\nWe appreciate your patience.`;

    const res = await sendText(cleanDigits, msg, apptBranch);
    if (res.ok) sentCount++;
    logBg(apptBranch || {}, `+${cleanDigits}`, "bot", apptBranch?.branch_name || "HealthSync", msg, {
      type: "delay_alert",
      appointment_id: appt.id,
      delay_minutes: mins,
    });
  }

  return { success: true, notified: sentCount, total_waiting: (waitingList || []).length };
}

function renderTemplate(template: string, vars: Record<string, string>): string {
  return template.replace(/\{([a-z_]+)\}/gi, (_, key) => vars[key.toLowerCase()] ?? "");
}

function pickTemplate(
  templates: Array<{ template_key: string; message_body: string; location_id?: string | null; clinic_id?: string | null }>,
  templateKey: string,
  clinicId?: string,
  locationId?: string
): string | null {
  const matching = templates.filter((t) => t.template_key === templateKey);
  if (matching.length === 0) return null;
  const branchMatch = locationId ? matching.find((t) => t.location_id === locationId) : null;
  const clinicMatch = clinicId ? matching.find((t) => t.clinic_id === clinicId && !t.location_id) : null;
  const globalMatch = matching.find((t) => !t.clinic_id && !t.location_id);
  return (branchMatch || clinicMatch || globalMatch)?.message_body || null;
}

async function handleScheduledReminders() {
  const todayStr = getISTDate(0).dateStr;
  const tomorrowStr = getISTDate(1).dateStr;
  const twoDaysStr = getISTDate(2).dateStr;
  const nowMs = Date.now();
  let apptRemindersSent = 0;
  let followUpRemindersSent = 0;

  const { data: upcoming } = await supabase
    .from("appointments")
    .select("id, scheduled_time, location_id, clinic_id, queue_token_no, patients(full_name, phone_number, phone), doctors(full_name)")
    .in("status", ["Waiting", "waiting", "Scheduled", "scheduled", "Confirmed", "confirmed"])
    .gte("scheduled_time", new Date(nowMs).toISOString())
    .lte("scheduled_time", `${twoDaysStr}T23:59:59+05:30`);

  const hasUpcoming = (upcoming || []).length > 0;
  if (hasUpcoming) {
    const [appConfig, sentRes, tplRes] = await Promise.all([
      getAppConfig(),
      supabase
        .from("whatsapp_messages")
        .select("message_text")
        .ilike("message_text", "%[REMINDER_%")
        .gte("created_at", `${getISTDate(-1).dateStr}T00:00:00+05:30`)
        .limit(1000),
      supabase
        .from("notification_templates")
        .select("template_key, message_body, location_id, clinic_id")
        .eq("channel", "whatsapp")
        .eq("is_active", true),
    ]);

    const sentTexts = (sentRes.data || []).map((r) => r.message_text || "");
    const templates = tplRes.data || [];
    const branchCache = new Map<string, BranchContext | undefined>();
    const baseUrl = FALLBACK_BASE_URL;

    for (const appt of upcoming || []) {
      const phone = (appt as any).patients?.phone_number || (appt as any).patients?.phone || "";
      const cleanDigitsRaw = String(phone).replace(/[^0-9]/g, "");
      if (cleanDigitsRaw.length < 10) continue;
      const cleanDigits = cleanDigitsRaw.length === 10 ? `91${cleanDigitsRaw}` : cleanDigitsRaw;

      const slotMs = new Date(appt.scheduled_time).getTime();
      const diffHours = (slotMs - nowMs) / 3600000;
      if (diffHours <= 0) continue;

      const leadRaw =
        (appt.location_id ? appConfig[`reminder_lead_time_hours::${appt.location_id}`] : undefined) ||
        appConfig.reminder_lead_time_hours ||
        "24,2,0.5";
      const leadHoursList = leadRaw
        .split(",")
        .map((s) => Number(s.trim()))
        .filter((n) => Number.isFinite(n) && n > 0)
        .sort((a, b) => a - b);

      const matchedLead = leadHoursList.find((h) => diffHours <= h);
      if (!matchedLead) continue;

      const tag = `[REMINDER_${matchedLead}H_${appt.id}]`;
      if (sentTexts.some((txt) => txt.includes(tag))) continue;

      let branch: BranchContext | undefined;
      if (appt.location_id) {
        if (!branchCache.has(appt.location_id)) {
          branchCache.set(appt.location_id, (await resolveBranchByLocationId(appt.location_id)) || undefined);
        }
        branch = branchCache.get(appt.location_id);
      }

      const slotTime = new Date(appt.scheduled_time).toLocaleTimeString("en-IN", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
        timeZone: "Asia/Kolkata",
      });
      const apptDateStr = new Date(appt.scheduled_time).toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        timeZone: "Asia/Kolkata",
      });
      const tokenDisplay = appt.queue_token_no ? `P${String(appt.queue_token_no).padStart(3, "0")}` : "-";
      const bookingLink = `${baseUrl}${branch?.booking_url || "/booking"}`;

      const customTpl = pickTemplate(
        templates,
        `reminder_${matchedLead}h`,
        appt.clinic_id || branch?.clinic_id,
        appt.location_id || branch?.location_id
      );

      const bodyText = customTpl
        ? renderTemplate(customTpl, {
          patient_name: (appt as any).patients?.full_name || "Patient",
          doctor_name: (appt as any).doctors?.full_name || "Doctor",
          token: tokenDisplay,
          date: apptDateStr,
          time: slotTime,
          branch_name: branch?.branch_name || "Clinic",
          clinic_name: branch?.clinic_name || "HealthSync",
          booking_link: bookingLink,
        })
        : `${matchedLead <= 0.5 ? "⏰ *Consultation Starting Soon (~30 mins)*" : `*Appointment Reminder (${matchedLead < 1 ? `${Math.round(matchedLead * 60)} mins` : `${matchedLead}h`})*`}\n` +
        `Dear *${(appt as any).patients?.full_name || "Patient"}*,\n\n` +
        `${matchedLead <= 0.5 ? "Your consultation time is close — please arrive at the clinic." : `Your consultation is scheduled for *${apptDateStr}* at *${slotTime}*.`}\n` +
        `🎫 Token: *${tokenDisplay}*\n` +
        `🩺 Doctor: *${(appt as any).doctors?.full_name || "Doctor"}*\n` +
        `⏰ Slot: *${apptDateStr} · ${slotTime}*\n` +
        (branch ? `🏥 Branch: ${branch.branch_name}\n` : "") +
        `\nDetails: ${bookingLink}`;

      const res = await sendText(cleanDigits, bodyText, branch);
      if (res.ok) apptRemindersSent++;
      logBg(branch || {}, `+${cleanDigits}`, "bot", branch?.branch_name || "HealthSync", `${bodyText}\n\nRef: ${tag}`);
    }
  }

  const { data: followUps } = await supabase
    .from("appointments")
    .select("id, next_visit_date, location_id, patients(full_name, phone_number, phone), doctors(full_name)")
    .eq("next_visit_date", tomorrowStr);

  for (const f of followUps || []) {
    const phone = (f as any).patients?.phone_number || (f as any).patients?.phone || "";
    const cleanDigitsRaw = String(phone).replace(/[^0-9]/g, "");
    if (cleanDigitsRaw.length < 10) continue;
    const cleanDigits = cleanDigitsRaw.length === 10 ? `91${cleanDigitsRaw}` : cleanDigitsRaw;

    const { data: alreadySent } = await supabase
      .from("whatsapp_messages")
      .select("id")
      .ilike("message_text", `%FOLLOWUP_${f.id}%`)
      .gte("created_at", `${todayStr}T00:00:00+05:30`)
      .limit(1)
      .maybeSingle();

    if (alreadySent) continue;

    const branch = f.location_id ? (await resolveBranchByLocationId(f.location_id)) || undefined : undefined;
    const msg =
      `*Follow-Up Visit Reminder*\n` +
      `Dear *${(f as any).patients?.full_name || "Patient"}*,\n\n` +
      `Your follow-up visit with *${(f as any).doctors?.full_name || "Doctor"}* is due tomorrow (*${tomorrowStr}*).\n` +
      `Reply *Hi* here to book your slot.`;

    const res = await sendText(cleanDigits, msg, branch);
    if (res.ok) followUpRemindersSent++;
    logBg(branch || {}, `+${cleanDigits}`, "bot", branch?.branch_name || "HealthSync", `${msg}\n\nRef: [FOLLOWUP_${f.id}]`);
  }

  return {
    success: true,
    checked_upcoming: (upcoming || []).length,
    appointment_reminders: apptRemindersSent,
    followup_reminders: followUpRemindersSent,
  };
}

async function handleCancelAlert(body: any) {
  const { appointmentId, reason, locationId } = body;
  if (!appointmentId) return { success: false, error: "appointmentId is required." };

  const { data: appt } = await supabase
    .from("appointments")
    .select("*, patients(full_name, phone_number, phone), doctors(full_name)")
    .eq("id", appointmentId)
    .maybeSingle();

  if (!appt) return { success: false, error: "Appointment not found." };

  const branch = (await resolveBranchByLocationId(locationId || appt.location_id)) || undefined;
  const phone = appt.patients?.phone_number || appt.patients?.phone || "";
  const cleanDigitsRaw = String(phone).replace(/[^0-9]/g, "");
  if (cleanDigitsRaw.length < 10) return { success: true, sent: false, note: "No valid patient phone" };
  const cleanDigits = cleanDigitsRaw.length === 10 ? `91${cleanDigitsRaw}` : cleanDigitsRaw;

  const slotIst = appt.scheduled_time
    ? new Date(appt.scheduled_time).toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
      timeZone: "Asia/Kolkata",
    })
    : "-";

  const msg =
    `*Appointment Cancelled*\n` +
    `Dear *${appt.patients?.full_name || "Patient"}*,\n\n` +
    `Your consultation with *${appt.doctors?.full_name || "Doctor"}* on *${slotIst}* has been cancelled.\n` +
    (reason ? `Reason: ${reason}\n` : "") +
    (branch ? `Branch: ${branch.branch_name}\n` : "") +
    `\nReply *Hi* anytime to book a new slot.`;

  const appConfig = await getAppConfig();
  const cancelledImageUrl = appConfig.whatsapp_cancelled_image_url || DEFAULT_CANCELLED_IMAGE_URL;
  let res = cancelledImageUrl
    ? await sendImage(cleanDigits, cancelledImageUrl, msg, branch)
    : { ok: false };
  if (!res?.ok) {
    res = await sendText(cleanDigits, msg, branch);
  }

  logBg(branch || {}, `+${cleanDigits}`, "bot", branch?.branch_name || "HealthSync", msg, {
    type: "cancel_alert",
    appointment_id: appointmentId,
    reason,
  });

  return { success: res.ok, sent: true };
}

async function handleNextTurnAlert(body: any) {
  const { doctorId, locationId, completedAppointmentId } = body;
  if (!doctorId) return { success: false, error: "doctorId is required." };

  const todayStr = getISTDate(0).dateStr;
  let q = supabase
    .from("appointments")
    .select("id, scheduled_time, location_id, queue_token_no, patients(full_name, phone_number, phone), doctors(full_name)")
    .eq("doctor_id", doctorId)
    .in("status", ["Waiting", "waiting", "Scheduled", "scheduled", "Confirmed", "confirmed"])
    .gte("scheduled_time", `${todayStr}T00:00:00+05:30`)
    .lte("scheduled_time", `${todayStr}T23:59:59+05:30`)
    .order("scheduled_time", { ascending: true })
    .order("queue_token_no", { ascending: true })
    .limit(2);

  if (locationId) q = q.eq("location_id", locationId);

  const { data: candidates } = await q;
  const nextAppt = (candidates || []).find((a) => a.id !== completedAppointmentId);
  if (!nextAppt) return { success: true, sent: false, note: "No waiting patient in queue" };

  const phone = (nextAppt as any).patients?.phone_number || (nextAppt as any).patients?.phone || "";
  const cleanDigitsRaw = String(phone).replace(/[^0-9]/g, "");
  if (cleanDigitsRaw.length < 10) return { success: true, sent: false, note: "No valid patient phone" };
  const cleanDigits = cleanDigitsRaw.length === 10 ? `91${cleanDigitsRaw}` : cleanDigitsRaw;

  const tag = `[TURN_ALERT_${nextAppt.id}]`;
  const { data: alreadySent } = await supabase
    .from("whatsapp_messages")
    .select("id")
    .ilike("message_text", `%${tag}%`)
    .gte("created_at", `${todayStr}T00:00:00+05:30`)
    .limit(1)
    .maybeSingle();

  if (alreadySent) return { success: true, sent: false, note: "Already notified" };

  const branch = nextAppt.location_id
    ? (await resolveBranchByLocationId(nextAppt.location_id)) || undefined
    : undefined;
  const slotTime = new Date(nextAppt.scheduled_time).toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata",
  });
  const tokenDisplay = nextAppt.queue_token_no
    ? `P${String(nextAppt.queue_token_no).padStart(3, "0")}`
    : "-";

  const msg =
    `🔔 *You're Next for Consultation!*\n` +
    `Dear *${(nextAppt as any).patients?.full_name || "Patient"}*,\n\n` +
    `Please get ready to enter the consultation room for *${(nextAppt as any).doctors?.full_name || "Doctor"}*.\n\n` +
    `🎫 Token: *${tokenDisplay}*\n` +
    `⏰ Slot: *${slotTime}*` +
    (branch ? `\n🏥 Branch: ${branch.branch_name}` : "");

  const appConfig = await getAppConfig();
  const turnAlertImageUrl = appConfig.whatsapp_turn_alert_image_url || DEFAULT_TURN_ALERT_IMAGE_URL;
  let res = turnAlertImageUrl
    ? await sendImage(cleanDigits, turnAlertImageUrl, msg, branch)
    : { ok: false };
  if (!res?.ok) {
    res = await sendText(cleanDigits, msg, branch);
  }
  logBg(branch || {}, `+${cleanDigits}`, "bot", branch?.branch_name || "HealthSync", `${msg}\n\nRef: ${tag}`, {
    type: "turn_alert",
    appointment_id: nextAppt.id,
  });

  return { success: res.ok, sent: true, next_appointment_id: nextAppt.id };
}

// ----------------------------------------------------------------------------
// 7. MAIN WEBHOOK SERVER (NO RETRIES, NO LOOPS, PURE WEBSOCKET TRIGGER)
// ----------------------------------------------------------------------------
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", {
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
        "Access-Control-Allow-Headers": "*",
      },
    });
  }

  const url = new URL(req.url);

  if (req.method === "GET") {
    const mode = url.searchParams.get("hub.mode");
    const token = url.searchParams.get("hub.verify_token");
    const challenge = url.searchParams.get("hub.challenge");
    if (mode === "subscribe" && token === VERIFY_TOKEN) {
      return new Response(challenge, { status: 200 });
    }
    return new Response("Forbidden: Invalid verify token", { status: 403 });
  }

  try {
    const body = await req.json();

    if (body.action === "reschedule_alert") {
      const result = await handleRescheduleAlert(body);
      return new Response(JSON.stringify(result), {
        status: 200,
        headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
      });
    }

    if (body.action === "cancel_alert") {
      const result = await handleCancelAlert(body);
      return new Response(JSON.stringify(result), {
        status: 200,
        headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
      });
    }

    if (body.action === "turn_alert" || body.action === "next_patient") {
      const result = await handleNextTurnAlert(body);
      return new Response(JSON.stringify(result), {
        status: 200,
        headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
      });
    }

    if (body.action === "delay_alert") {
      const result = await handleDoctorDelayAlert(body);
      return new Response(JSON.stringify(result), {
        status: 200,
        headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
      });
    }

    if (body.action === "run_reminders") {
      const result = await handleScheduledReminders();
      return new Response(JSON.stringify(result), {
        status: 200,
        headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
      });
    }

    // 1. OUTBOUND SYSTEM ALERTS
    const recipient = body.recipientPhone || body.to || body.phone;
    const messageContent = body.message || body.text;

    if (recipient && messageContent) {
      const cleanDigits = String(recipient).replace(/[^0-9]/g, "");
      const lastSentTime = recentConfirmations.get(cleanDigits) || 0;
      if (Date.now() - lastSentTime < 60000) {
        return new Response(JSON.stringify({ status: "suppressed_secondary_message" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }

      let outboundBranch: BranchContext | undefined;
      if (body.locationId || body.location_id) {
        outboundBranch = (await resolveBranchByLocationId(body.locationId || body.location_id)) || undefined;
      }

      const phoneWithPlus = "+" + cleanDigits;
      const result = await sendText(cleanDigits, messageContent, outboundBranch);
      logBg(
        outboundBranch || {},
        phoneWithPlus,
        "bot",
        outboundBranch ? `${outboundBranch.clinic_name} (${outboundBranch.branch_name})` : "HealthSync Bot",
        messageContent,
        { type: "outbound_system_alert" }
      );

      return new Response(JSON.stringify({ success: result.ok, result }), {
        status: 200,
        headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
      });
    }

    // 2. INBOUND CONVERSATIONAL ENGINE
    const value = body?.entry?.[0]?.changes?.[0]?.value;
    if (!value) {
      return new Response(JSON.stringify({ status: "ignored_no_change" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    if (value.statuses || !value.messages || !value.messages.length) {
      return new Response(JSON.stringify({ status: "status_ignored" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    const incomingPhoneId = value.metadata?.phone_number_id || null;
    const displayPhoneNumber = value.metadata?.display_phone_number || null;

    const [branch, appConfig] = await Promise.all([
      cached(
        `branch:${url.pathname}${url.search}:${incomingPhoneId || ""}:${displayPhoneNumber || ""}`,
        300_000,
        () => resolveBranchFromRequest(url, incomingPhoneId, displayPhoneNumber)
      ),
      getAppConfig(),
    ]);

    if (!branch) {
      return new Response(JSON.stringify({ error: "No active clinic branch found" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    const baseUrl = FALLBACK_BASE_URL;
    const rawTriggerKeywords = [
      appConfig[`whatsapp_trigger_keyword::${branch.location_id}`],
      appConfig.whatsapp_trigger_keyword,
      appConfig[`bot_greeting_keywords::${branch.location_id}`],
      appConfig.bot_greeting_keywords,
    ]
      .filter(Boolean)
      .join(",");
    const customGreetings = rawTriggerKeywords
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    const customResets = (
      appConfig[`bot_reset_keywords::${branch.location_id}`] ||
      appConfig.bot_reset_keywords ||
      ""
    )
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);

    const messages = value?.messages ?? [];

    for (const msg of messages) {
      const from = msg.from;
      if (!from) continue;

      if (msg.id) {
        const now = Date.now();
        for (const [id, ts] of processedMessageIds) if (now - ts > 10 * 60 * 1000) processedMessageIds.delete(id);
        if (processedMessageIds.has(msg.id)) continue;
        processedMessageIds.set(msg.id, now);
        runInBackground(markReadAndTyping(msg.id, branch));
      }

      const cleanDigits = from.replace(/[^0-9]/g, "");
      const phoneWithPlus = "+" + cleanDigits;
      const metaProfileName = value?.contacts?.[0]?.profile?.name ?? "Patient";

      const buttonId = msg.interactive?.button_reply?.id;
      const listId = msg.interactive?.list_reply?.id;
      const rawText = msg.text?.body?.trim() ?? "";
      const textLower = rawText.toLowerCase();
      const selectedId = buttonId || listId || rawText;
      const isUnsupportedType = Boolean(msg.type) && !["text", "interactive", "button"].includes(msg.type);

      let activeSession = await getLatestSession(branch, phoneWithPlus, cleanDigits);
      let currentStage = activeSession?.booking_stage || activeSession?.status || "idle";

      runInBackground(
        logMessage(
          branch,
          phoneWithPlus,
          "patient",
          metaProfileName,
          isUnsupportedType
            ? `[${msg.type || "media"}]`
            : msg.interactive?.button_reply?.title || msg.interactive?.list_reply?.title || selectedId,
          body,
          activeSession?.doctor_id || null
        )
      );

      // Respect per-branch Enable WhatsApp Auto-Responder setting (logs message, skips bot reply when false)
      const locId = branch.location_id;
      const autoRespRaw =
        (locId
          ? appConfig[`whatsapp_booking_enabled::${locId}`] ??
          appConfig[`enable_whatsapp_autoresponder::${locId}`] ??
          appConfig[`enable_whatsapp_auto_responder::${locId}`]
          : undefined) ??
        appConfig.whatsapp_booking_enabled ??
        appConfig.enable_whatsapp_autoresponder ??
        appConfig.enable_whatsapp_auto_responder ??
        "true";
      if (String(autoRespRaw).trim().toLowerCase() === "false") {
        continue;
      }

      if (isUnsupportedType) {
        await sendText(from, MSG.mediaNotSupported, branch);
        continue;
      }

      if (currentStage === "received" || currentStage === "booked" || currentStage === "confirmed") {
        currentStage = "idle";
      }

      const greetings = ["hi", "hello", "hlo", "hey", "start", "book", "namaste", "vanakkam", ...customGreetings];
      const resets = ["reset", "cancel", "menu", ...customResets];
      const isGreeting = greetings.includes(textLower) || selectedId === "btn_book";

      if (resets.includes(textLower) || selectedId === "btn_cancel") {
        await safeCreateSession(branch, phoneWithPlus, {
          patient_name: activeSession?.patient_name || metaProfileName,
          booking_stage: "idle",
          status: "idle",
          message_text: "Session Reset",
        });

        await sendText(from, MSG.reset(branch), branch);
        continue;
      }

      if (!isGreeting && currentStage === "idle") {
        let { data: lastBotMsg, error: msgRecoveryErr } = await supabase
          .from("whatsapp_messages")
          .select("message_text")
          .eq("location_id", branch.location_id)
          .or(`phone_number.eq.${phoneWithPlus},phone_number.eq.${cleanDigits}`)
          .eq("sender", "bot")
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();

        if (msgRecoveryErr) {
          const fallbackMsg = await supabase
            .from("whatsapp_messages")
            .select("message_text")
            .or(`phone_number.eq.${phoneWithPlus},phone_number.eq.${cleanDigits}`)
            .eq("sender", "bot")
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle();
          lastBotMsg = fallbackMsg.data;
        }

        const lastText = lastBotMsg?.message_text || "";
        if (lastText.includes("full name")) currentStage = "awaiting_name";
        else if (lastText.includes("your age")) currentStage = "awaiting_age";
        else if (lastText.includes("your gender")) currentStage = "awaiting_gender";
        else if (lastText.includes("which doctor") || lastText.includes("Which doctor")) currentStage = "awaiting_doctor";
        else if (lastText.includes("appointment date")) currentStage = "awaiting_date";
        else if (lastText.includes("preferred consultation time")) currentStage = "awaiting_slot_period";
        else if (lastText.includes("available appointment slots")) currentStage = "awaiting_slot";
        else if (lastText.includes("review your appointment details")) currentStage = "awaiting_confirmation";
      }

      // STAGE 0: GREETING -> SEND WELCOME BANNER CARD (WITH ONLINE BOOKING BUTTON) + ASK FULL NAME
      if (currentStage === "idle" || isGreeting) {
        const welcomeImageUrl =
          appConfig.whatsapp_welcome_image_url || DEFAULT_WELCOME_IMAGE_URL;

        const rawBookingPath = branch.booking_url || "/booking";
        const cleanBookingPath = /^https?:\/\//i.test(rawBookingPath)
          ? rawBookingPath.replace(/^https?:\/\/[^/]+/i, "")
          : rawBookingPath;
        const baseBookingUrl = `${baseUrl}${cleanBookingPath.startsWith("/") ? "" : "/"}${cleanBookingPath}`;
        const ttlRaw =
          appConfig[`booking_link_ttl_hours::${branch.location_id}`] ||
          appConfig.booking_link_ttl_hours ||
          "2";
        const ttlHours = Math.max(1, parseInt(ttlRaw, 10) || 2);
        const expTs = Date.now() + ttlHours * 3600_000;
        const branchBookingUrl = `${baseBookingUrl}${baseBookingUrl.includes("?") ? "&" : "?"}exp=${expTs}`;
        const subtleFooterUrl = baseUrl.replace(/^https?:\/\//i, "");

        const customWelcomeTpl =
          appConfig[`whatsapp_welcome_template::${branch.location_id}`] ||
          appConfig.whatsapp_welcome_template ||
          "";
        const welcomeMsg = customWelcomeTpl.trim()
          ? renderTemplate(customWelcomeTpl, {
            clinic_name: branch.clinic_name,
            branch_name: branch.branch_name,
            booking_link: branchBookingUrl,
            link: branchBookingUrl,
            url: branchBookingUrl,
            phone: branch.branch_phone || "",
            address: branch.address || "",
          }).trim()
          : MSG.welcome(branch);

        const sendWelcome = async () => {
          if (welcomeImageUrl) {
            const ctaRes = await sendImageCtaUrl(
              from,
              welcomeImageUrl,
              welcomeMsg,
              subtleFooterUrl,
              "Online Booking",
              branchBookingUrl,
              branch
            );
            if (ctaRes?.ok) return ctaRes;

            const imgRes = await sendImage(from, welcomeImageUrl, welcomeMsg, branch);
            if (imgRes?.ok) return imgRes;
          }
          return await sendText(from, welcomeMsg, branch);
        };

        const [createdSession] = await Promise.all([
          safeCreateSession(branch, phoneWithPlus, {
            patient_name: metaProfileName,
            patient_age: null,
            patient_gender: null,
            doctor_id: null,
            booking_stage: "awaiting_name",
            status: "awaiting_name",
            message_text: rawText || "Hi",
          }),
          sendWelcome(),
        ]);
        activeSession = createdSession;
        await new Promise((resolve) => setTimeout(resolve, 600));
        await sendText(from, MSG.askName, branch);
        logBg(branch, phoneWithPlus, "bot", `${branch.clinic_name} (${branch.branch_name})`, `${welcomeMsg}\n\n${MSG.askName}`);
        continue;
      }

      // STAGE 1: PATIENT NAME
      if (currentStage === "awaiting_name") {
        const cleanName = rawText.trim();
        if (cleanName.length < 2 || !/[a-zA-Z]/.test(cleanName)) {
          await sendText(from, MSG.nameRetry, branch);
          logBg(branch, phoneWithPlus, "bot", branch.branch_name, MSG.nameRetry);
          continue;
        }

        const agePrompt = MSG.agePrompt(cleanName);
        if (!activeSession?.id) {
          const [createdSession] = await Promise.all([
            safeCreateSession(branch, phoneWithPlus, {
              patient_name: cleanName,
              booking_stage: "awaiting_age",
              status: "awaiting_age",
            }),
            sendText(from, agePrompt, branch),
          ]);
          activeSession = createdSession;
        } else {
          await Promise.all([
            safeUpdateSession(activeSession.id, {
              patient_name: cleanName,
              booking_stage: "awaiting_age",
              status: "awaiting_age",
            }),
            sendText(from, agePrompt, branch),
          ]);
        }

        logBg(branch, phoneWithPlus, "bot", branch.branch_name, agePrompt);
        continue;
      }

      // STAGE 2: AGE
      if (currentStage === "awaiting_age") {
        const parsedAge = parseInt(rawText.replace(/[^0-9]/g, ""), 10);
        if (isNaN(parsedAge) || parsedAge < 1 || parsedAge > 120) {
          await sendText(from, MSG.ageRetry, branch);
          logBg(branch, phoneWithPlus, "bot", branch.branch_name, MSG.ageRetry);
          continue;
        }

        const genderPrompt = MSG.genderPrompt(parsedAge);
        const [, gRes] = await Promise.all([
          safeUpdateSession(activeSession?.id, {
            patient_age: parsedAge,
            booking_stage: "awaiting_gender",
            status: "awaiting_gender",
          }),
          sendButtons(
            from,
            genderPrompt,
            [
              { id: "gender_male", title: "Male" },
              { id: "gender_female", title: "Female" },
              { id: "gender_other", title: "Other" },
            ],
            branch
          ),
        ]);
        if (!gRes?.ok) {
          await sendText(from, genderPrompt, branch);
        }

        logBg(branch, phoneWithPlus, "bot", branch.branch_name, genderPrompt);
        continue;
      }

      // STAGE 3: GENDER
      if (currentStage === "awaiting_gender") {
        const gInput = selectedId.toLowerCase().trim();
        let chosenGender = "";
        if (gInput === "gender_male" || gInput === "1" || gInput === "male" || gInput === "m") chosenGender = "Male";
        else if (gInput === "gender_female" || gInput === "2" || gInput === "female" || gInput === "f") chosenGender = "Female";
        else if (gInput === "gender_other" || gInput === "3" || gInput === "other") chosenGender = "Other";

        if (!chosenGender) {
          await sendButtons(
            from,
            MSG.genderRetry,
            [
              { id: "gender_male", title: "Male" },
              { id: "gender_female", title: "Female" },
              { id: "gender_other", title: "Other" },
            ],
            branch
          );
          logBg(branch, phoneWithPlus, "bot", branch.branch_name, MSG.genderRetry);
          continue;
        }

        const docList = await cached(`docs:${branch.location_id}`, 120_000, () => getBranchDoctors(branch));
        if (docList.length === 0) {
          await sendText(from, MSG.noDoctors(branch), branch);
          continue;
        }

        const rawCurr = String(
          appConfig[`currency_symbol::${branch.location_id}`] ||
          appConfig[`display_currency::${branch.location_id}`] ||
          appConfig.currency_symbol ||
          appConfig.display_currency ||
          "₹"
        ).trim();
        const currUpper = rawCurr.toUpperCase();
        const currencySymbol = currUpper.includes("USD") || rawCurr.includes("$")
          ? "$"
          : currUpper.includes("AED")
            ? "AED "
            : currUpper.includes("SAR")
              ? "SAR "
              : "₹";

        const patientName = activeSession?.patient_name || metaProfileName;
        const patientAgeDisplay = activeSession?.patient_age ? `${activeSession.patient_age} yrs, ` : "";
        const doctorPrompt = MSG.doctorPrompt(
          branch,
          patientName,
          patientAgeDisplay,
          chosenGender,
          docList,
          currencySymbol
        );

        const updateGenderSession = safeUpdateSession(activeSession?.id, {
          patient_gender: chosenGender,
          booking_stage: "awaiting_doctor",
          status: "awaiting_doctor",
        });

        if (docList.length <= 3) {
          const docButtons = docList.map((d) => ({
            id: `doc_${d.id}`,
            title: d.full_name.substring(0, 20),
          }));
          const [, btnRes] = await Promise.all([
            updateGenderSession,
            sendButtons(from, doctorPrompt, docButtons, branch),
          ]);
          if (!btnRes?.ok) await sendText(from, doctorPrompt, branch);
        } else {
          const docRows = docList.map((d) => ({
            id: `doc_${d.id}`,
            title: d.full_name,
            description: `${d.specialization}${d.consultation_fee ? ` · ${currencySymbol}${d.consultation_fee}` : ""}`,
          }));
          const [, listRes] = await Promise.all([
            updateGenderSession,
            sendList(
              from,
              branch.clinic_name,
              MSG.doctorListBody(branch),
              "Choose Doctor",
              "Available Doctors",
              docRows,
              branch
            ),
          ]);
          if (!listRes?.ok) await sendText(from, doctorPrompt, branch);
        }

        logBg(branch, phoneWithPlus, "bot", branch.branch_name, doctorPrompt);
        continue;
      }

      // STAGE 4: DOCTOR SELECTED
      if (currentStage === "awaiting_doctor") {
        const docList = await cached(`docs:${branch.location_id}`, 120_000, () => getBranchDoctors(branch));
        let chosenDoc: Doctor | undefined;

        if (selectedId.startsWith("doc_")) {
          const docId = selectedId.replace("doc_", "");
          chosenDoc = docList.find((d) => d.id === docId);
        } else {
          const typedNum = parseInt(rawText, 10);
          if (typedNum && docList[typedNum - 1]) {
            chosenDoc = docList[typedNum - 1];
          } else if (textLower.length >= 2) {
            chosenDoc = docList.find((d) => d.full_name.toLowerCase().includes(textLower));
          }
        }

        if (!chosenDoc) {
          const retryDoc = MSG.doctorRetry(docList.length);
          await sendText(from, retryDoc, branch);
          logBg(branch, phoneWithPlus, "bot", branch.branch_name, retryDoc);
          continue;
        }

        const { maxDays, options: dateOptions } = getAdvanceDateOptions(appConfig, branch.location_id);
        const doctorHeader = MSG.doctorHeader(branch, chosenDoc);

        const [, datePrompt] = await Promise.all([
          safeUpdateSession(activeSession?.id, {
            doctor_id: chosenDoc.id,
            doctor_name: chosenDoc.full_name,
            booking_stage: "awaiting_date",
            status: "awaiting_date",
          }),
          sendDateSelectionPrompt(from, branch, doctorHeader, maxDays, dateOptions, false),
        ]);
        logBg(branch, phoneWithPlus, "bot", branch.branch_name, datePrompt);
        continue;
      }

      // STAGE 5: DATE SELECTED
      if (currentStage === "awaiting_date") {
        const { maxDays, options: dateOptions } = getAdvanceDateOptions(appConfig, branch.location_id);
        const todayIst = getISTDate(0);

        let selectedOption: AdvanceDateOption | null = null;
        if (selectedId.startsWith("date_")) {
          const idPart = selectedId.replace("date_", "").trim();
          if (idPart === "today") selectedOption = dateOptions[0] || null;
          else if (idPart === "tomorrow") selectedOption = dateOptions[1] || null;
          else selectedOption = dateOptions.find((d) => d.dateStr === idPart) || null;
        } else if (textLower === "today") {
          selectedOption = dateOptions[0] || null;
        } else if (textLower === "tomorrow") {
          selectedOption = dateOptions[1] || null;
        } else {
          const typedNum = parseInt(rawText, 10);
          if (!isNaN(typedNum) && String(typedNum) === rawText.trim() && dateOptions[typedNum - 1]) {
            selectedOption = dateOptions[typedNum - 1];
          } else if (/^\d{4}-\d{2}-\d{2}$/.test(rawText.trim())) {
            const targetStr = rawText.trim();
            const todayMidnight = new Date(`${todayIst.dateStr}T00:00:00+05:30`).getTime();
            const targetMidnight = new Date(`${targetStr}T00:00:00+05:30`).getTime();
            const diffDays = Math.round((targetMidnight - todayMidnight) / 86400000);
            if (!isNaN(diffDays) && diffDays >= 0 && diffDays < maxDays) {
              const customInfo = getISTDate(diffDays);
              selectedOption = {
                offsetDays: diffDays,
                dateStr: customInfo.dateStr,
                displayStr: customInfo.displayStr,
                label: diffDays === 0 ? "Today" : diffDays === 1 ? "Tomorrow" : customInfo.displayStr,
                isToday: diffDays === 0,
              };
            }
          } else if (textLower.length >= 3) {
            selectedOption =
              dateOptions.find((d) => d.displayStr.toLowerCase().includes(textLower)) || null;
          }
        }

        if (!selectedOption) {
          const retryDatePrompt = await sendDateSelectionPrompt(from, branch, "", maxDays, dateOptions, true);
          logBg(branch, phoneWithPlus, "bot", branch.branch_name, retryDatePrompt);
          continue;
        }

        const istInfo = getISTDate(selectedOption.offsetDays);
        const chosenDate = selectedOption.dateStr;
        const dateLabel = selectedOption.label;
        const isToday = selectedOption.isToday;
        const doctorId = activeSession?.doctor_id;

        if (!doctorId) {
          await sendText(from, MSG.sessionDoctorMissing, branch);
          continue;
        }

        const [docLookup, slotResult] = await Promise.all([
          activeSession?.doctor_name
            ? Promise.resolve({ data: { full_name: activeSession.doctor_name } })
            : supabase
              .from("doctors")
              .select("full_name, specialization, phone")
              .eq("id", doctorId)
              .single(),
          fetchDoctorOpenSlots(doctorId, chosenDate, isToday, istInfo, appConfig, branch.location_id),
        ]);
        const docData = docLookup.data;
        const { slots: availableSlots, isHoliday, holidayReason } = slotResult;

        if (availableSlots.length === 0) {
          const quotaMsg = isHoliday
            ? MSG.doctorOnLeave(dateLabel, chosenDate, holidayReason)
            : MSG.noSlots(docData?.full_name, branch, dateLabel);

          await sendText(from, quotaMsg, branch);
          logBg(branch, phoneWithPlus, "bot", branch.branch_name, quotaMsg);
          continue;
        }

        const periods = getAvailablePeriods(availableSlots);
        const periodText = MSG.slotPeriodPrompt(
          docData?.full_name,
          branch,
          dateLabel,
          istInfo.displayStr,
          periods
        );

        const periodBtns = periods.map((p) => ({
          id: `period_${p.key}`,
          title: `${p.label} (${p.count})`,
        }));

        const [, periodRes] = await Promise.all([
          safeUpdateSession(activeSession?.id, {
            preferred_date: chosenDate,
            booking_stage: "awaiting_slot_period",
            status: "awaiting_slot_period",
            available_slots_cache: availableSlots,
          }),
          sendButtons(from, periodText, periodBtns, branch),
        ]);
        if (!periodRes?.ok) {
          await sendText(from, periodText, branch);
        }

        logBg(branch, phoneWithPlus, "bot", branch.branch_name, periodText);
        continue;
      }

      // STAGE 5B: TIME WINDOW SELECTED
      if (currentStage === "awaiting_slot_period") {
        const allSlots: any[] = activeSession?.available_slots_cache || [];
        if (allSlots.length === 0) {
          await sendText(from, MSG.sessionDoctorMissing, branch);
          continue;
        }

        const periods = getAvailablePeriods(allSlots);
        let chosenPeriod: "morning" | "afternoon" | "evening" | null = null;

        if (selectedId.startsWith("period_")) {
          const pKey = selectedId.replace("period_", "") as "morning" | "afternoon" | "evening";
          if (periods.some((p) => p.key === pKey)) chosenPeriod = pKey;
        } else {
          const typedNum = parseInt(rawText, 10);
          if (!isNaN(typedNum) && String(typedNum) === rawText.trim() && periods[typedNum - 1]) {
            chosenPeriod = periods[typedNum - 1].key;
          } else if (textLower.includes("morn")) {
            if (periods.some((p) => p.key === "morning")) chosenPeriod = "morning";
          } else if (textLower.includes("after")) {
            if (periods.some((p) => p.key === "afternoon")) chosenPeriod = "afternoon";
          } else if (textLower.includes("even")) {
            if (periods.some((p) => p.key === "evening")) chosenPeriod = "evening";
          }
        }

        if (!chosenPeriod) {
          const retryText = MSG.slotPeriodRetry(periods);
          const retryRes = await sendButtons(
            from,
            retryText,
            periods.map((p) => ({ id: `period_${p.key}`, title: `${p.label} (${p.count})` })),
            branch
          );
          if (!retryRes?.ok) await sendText(from, retryText, branch);
          logBg(branch, phoneWithPlus, "bot", branch.branch_name, retryText);
          continue;
        }

        const filteredSlots = allSlots.filter((s) => getSlotPeriod(s.scheduled_time) === chosenPeriod);
        const periodLabel =
          chosenPeriod === "morning" ? "Morning" : chosenPeriod === "afternoon" ? "Afternoon" : "Evening";

        const chosenDate = activeSession?.preferred_date || getISTDate(0).dateStr;
        const todayStr = getISTDate(0).dateStr;
        const tomorrowStr = getISTDate(1).dateStr;
        const dateLabel =
          chosenDate === todayStr
            ? "Today"
            : chosenDate === tomorrowStr
              ? "Tomorrow"
              : new Date(`${chosenDate}T12:00:00+05:30`).toLocaleDateString("en-US", {
                weekday: "short",
                month: "short",
                day: "numeric",
                timeZone: "Asia/Kolkata",
              });
        const displayStr = new Date(`${chosenDate}T12:00:00+05:30`).toLocaleDateString("en-US", {
          weekday: "short",
          month: "short",
          day: "numeric",
          timeZone: "Asia/Kolkata",
        });

        let docName = activeSession?.doctor_name;
        if (!docName && activeSession?.doctor_id) {
          const { data: dRow } = await supabase
            .from("doctors")
            .select("full_name")
            .eq("id", activeSession.doctor_id)
            .maybeSingle();
          docName = dRow?.full_name;
        }

        const slotMenuText = MSG.slotMenu(
          docName || "Doctor",
          branch,
          dateLabel,
          displayStr,
          filteredSlots,
          periodLabel
        );

        await Promise.all([
          safeUpdateSession(activeSession?.id, {
            booking_stage: "awaiting_slot",
            status: "awaiting_slot",
            available_slots_cache: filteredSlots,
          }),
          sendSlotListPage(from, branch, slotMenuText, `${periodLabel} Slots`, filteredSlots, 0),
        ]);

        logBg(branch, phoneWithPlus, "bot", branch.branch_name, slotMenuText);
        continue;
      }

      // STAGE 6: SLOT SELECTED
      if (currentStage === "awaiting_slot") {
        const cachedSlots: any[] = activeSession?.available_slots_cache || [];

        if (selectedId.startsWith("slot_page_")) {
          const nextOffset = Math.max(0, parseInt(selectedId.replace("slot_page_", ""), 10) || 0);
          const pageHeader = `Showing slots ${nextOffset + 1}–${Math.min(cachedSlots.length, nextOffset + 9)} of ${cachedSlots.length}.\n\n` +
            cachedSlots
              .slice(nextOffset, nextOffset + 10)
              .map((s, idx) => `${nextOffset + idx + 1}. ${s.time_str}`)
              .join("\n");
          await sendSlotListPage(from, branch, pageHeader, "Available Slots", cachedSlots, nextOffset);
          continue;
        }

        let chosenSlot: any = null;

        if (selectedId.startsWith("slot_")) {
          const idx = parseInt(selectedId.replace("slot_", ""), 10);
          chosenSlot = cachedSlots[idx];
        } else if (/^\d+$/.test(rawText.trim())) {
          const typedNum = parseInt(rawText.trim(), 10);
          if (typedNum && cachedSlots[typedNum - 1]) {
            chosenSlot = cachedSlots[typedNum - 1];
          }
        } else {
          const normalizeTime = (t: string) => t.toLowerCase().replace(/\s+/g, "").replace(/^0/, "");
          const targetTime = normalizeTime(rawText);
          chosenSlot = cachedSlots.find((s) => {
            const slotNorm = normalizeTime(s.time_str);
            return (
              slotNorm === targetTime ||
              slotNorm.replace(/(am|pm)$/i, "") === targetTime.replace(/(am|pm)$/i, "")
            );
          });
        }

        if (!chosenSlot) {
          await sendText(from, MSG.slotRetry, branch);
          logBg(branch, phoneWithPlus, "bot", branch.branch_name, MSG.slotRetry);
          continue;
        }

        const patientName = activeSession?.patient_name?.trim();
        const patientAge = activeSession?.patient_age ?? null;
        const patientGender = activeSession?.patient_gender ?? null;
        const doctorId = activeSession?.doctor_id;

        if (!patientName || !doctorId || !chosenSlot?.scheduled_time) {
          await sendText(from, MSG.detailsMissing, branch);
          continue;
        }

        let docName = activeSession?.doctor_name;
        if (!docName) {
          const { data: docRow } = await supabase
            .from("doctors")
            .select("full_name")
            .eq("id", doctorId)
            .maybeSingle();
          docName = docRow?.full_name || "Doctor";
        }

        const chosenDate = activeSession?.preferred_date || getISTDate(0).dateStr;
        const dateDisplay = new Date(`${chosenDate}T12:00:00+05:30`).toLocaleDateString("en-GB", {
          day: "2-digit",
          month: "short",
          year: "numeric",
          timeZone: "Asia/Kolkata",
        });
        const periodKey = getSlotPeriod(chosenSlot.scheduled_time);
        const preferredTimeLabel =
          periodKey === "morning" ? "Morning" : periodKey === "afternoon" ? "Afternoon" : "Evening";

        const reviewText = MSG.reviewSummary({
          patientName,
          age: patientAge,
          gender: patientGender,
          doctorName: docName,
          appointmentDate: dateDisplay,
          preferredTime: preferredTimeLabel,
          selectedSlot: chosenSlot.time_str,
        });

        const [, confirmBtnRes] = await Promise.all([
          safeUpdateSession(activeSession?.id, {
            booking_stage: "awaiting_confirmation",
            status: "awaiting_confirmation",
            selected_slot: chosenSlot.time_str,
            slot_timestamp: chosenSlot.scheduled_time,
          }),
          sendButtons(
            from,
            reviewText,
            [
              { id: "confirm_yes", title: "Confirm Booking" },
              { id: "confirm_no", title: "Cancel Booking" },
            ],
            branch
          ),
        ]);
        if (!confirmBtnRes?.ok) {
          await sendText(from, `${reviewText}\n\nReply *Confirm* or *Cancel*.`, branch);
        }

        logBg(branch, phoneWithPlus, "bot", branch.branch_name, reviewText);
        continue;
      }

      // STAGE 7: CONFIRMATION -> SAVE IN BACKEND + VIEW BOOKING PASS
      if (currentStage === "awaiting_confirmation") {
        const cInput = selectedId.toLowerCase().trim();
        const isCancel =
          cInput === "confirm_no" ||
          cInput === "cancel" ||
          cInput === "cancel booking" ||
          cInput === "no" ||
          cInput === "2";
        const isConfirm =
          cInput === "confirm_yes" ||
          cInput === "confirm" ||
          cInput === "confirm booking" ||
          cInput === "yes" ||
          cInput === "1";

        if (isCancel) {
          const cancelledImageUrl =
            appConfig.whatsapp_cancelled_image_url || DEFAULT_CANCELLED_IMAGE_URL;
          const sendCancelled = async () => {
            if (cancelledImageUrl) {
              const imgRes = await sendImage(from, cancelledImageUrl, MSG.bookingCancelled, branch);
              if (imgRes?.ok) return imgRes;
            }
            return await sendText(from, MSG.bookingCancelled, branch);
          };

          await Promise.all([
            safeUpdateSession(activeSession?.id, {
              booking_stage: "idle",
              status: "cancelled",
              message_text: "Booking Cancelled by Patient",
            }),
            sendCancelled(),
          ]);
          logBg(branch, phoneWithPlus, "bot", branch.branch_name, MSG.bookingCancelled);
          continue;
        }

        if (!isConfirm) {
          await sendButtons(
            from,
            `Please tap *Confirm Booking* or *Cancel Booking*.`,
            [
              { id: "confirm_yes", title: "Confirm Booking" },
              { id: "confirm_no", title: "Cancel Booking" },
            ],
            branch
          );
          continue;
        }

        const patientName = activeSession?.patient_name?.trim();
        const patientAge = activeSession?.patient_age ?? null;
        const patientGender = activeSession?.patient_gender ?? null;
        const doctorId = activeSession?.doctor_id;
        const slotTimestamp = activeSession?.slot_timestamp;
        const selectedSlotLabel = activeSession?.selected_slot || "";

        if (!patientName || !doctorId || !slotTimestamp) {
          await sendText(from, MSG.detailsMissing, branch);
          continue;
        }

        const [{ data: docData }, bookingResult] = await Promise.all([
          supabase
            .from("doctors")
            .select("full_name, specialization, phone")
            .eq("id", doctorId)
            .single(),
          saveWhatsAppAppointment({
            branch,
            doctorId,
            doctorName: activeSession?.doctor_name || "Doctor",
            patientName,
            patientAge,
            patientGender,
            phoneWithPlus,
            scheduledTimeIso: slotTimestamp,
            assignedSlotLabel: selectedSlotLabel,
            sessionId: activeSession?.id,
          }),
        ]);

        if (!bookingResult?.success && bookingResult?.error_code === "SLOT_TAKEN") {
          const chosenDate = activeSession?.preferred_date || getISTDate(0).dateStr;
          const isToday = chosenDate === getISTDate(0).dateStr;
          const { slots: altSlots } = await fetchDoctorOpenSlots(
            doctorId,
            chosenDate,
            isToday,
            getISTDate(0),
            appConfig,
            branch.location_id
          );

          if (altSlots.length > 0) {
            const topAlts = altSlots.slice(0, 5);
            await safeUpdateSession(activeSession?.id, {
              booking_stage: "awaiting_slot",
              status: "awaiting_slot",
              available_slots_cache: topAlts,
            });
            const altMsg = MSG.slotTakenAlternatives(topAlts);
            await sendList(
              from,
              branch.clinic_name,
              altMsg,
              "Pick Another Slot",
              "Available Alternatives",
              topAlts.map((s, idx) => ({
                id: `slot_${idx}`,
                title: s.time_str,
                description: `${s.duration_mins} mins consultation`,
              })),
              branch
            );
            logBg(branch, phoneWithPlus, "bot", branch.branch_name, altMsg);
            continue;
          }
        }

        if (!bookingResult?.success) {
          await sendText(from, MSG.bookingFailed(bookingResult?.error_message), branch);
          continue;
        }

        const tokenDisplay =
          bookingResult.token_display || `P${String(bookingResult.queue_token_no || 1).padStart(3, "0")}`;
        const assignedSlot = bookingResult.assigned_slot || selectedSlotLabel;
        const scheduledDateStr = new Date(bookingResult.scheduled_time).toLocaleDateString("en-GB", {
          day: "2-digit",
          month: "short",
          year: "numeric",
          timeZone: "Asia/Kolkata",
        });

        const rawBookingPath = bookingResult.booking_url || branch.booking_url || "/booking";
        const cleanBookingPath = /^https?:\/\//i.test(rawBookingPath)
          ? rawBookingPath.replace(/^https?:\/\/[^/]+/i, "")
          : rawBookingPath;
        const branchBookingUrl = `${baseUrl}${cleanBookingPath.startsWith("/") ? "" : "/"}${cleanBookingPath}`;
        const viewPassUrl = bookingResult.appointment_id
          ? `${branchBookingUrl}${branchBookingUrl.includes("?") ? "&" : "?"}appointmentId=${bookingResult.appointment_id}`
          : branchBookingUrl;
        const confClinicName = bookingResult.clinic_name || branch.clinic_name;
        const confBranchName = bookingResult.branch_name || branch.branch_name;
        const confDoctorName = bookingResult.doctor_name || docData?.full_name;

        recentConfirmations.set(cleanDigits, Date.now());

        const cardFields = {
          appointmentId: bookingResult.appointment_id,
          token: tokenDisplay,
          patient: patientName,
          age: patientAge,
          gender: patientGender,
          date: scheduledDateStr,
          time: assignedSlot,
          doctor: confDoctorName,
          clinic: confClinicName,
          branch: confBranchName,
          address: branch.address,
          landmark: branch.landmark,
          phone: branch.branch_phone,
          mapLink: branch.map_link,
          visitingRules: branch.visiting_rules,
          url: viewPassUrl,
        };

        const fullTextCard = MSG.confirmationText(cardFields);
        const captionCard = MSG.confirmationCaption(cardFields);
        const confirmedImageUrl =
          appConfig.whatsapp_confirmed_image_url || DEFAULT_CONFIRMED_IMAGE_URL;
        const subtleFooterUrl = baseUrl.replace(/^https?:\/\//i, "");

        const sendConfirmed = async () => {
          if (confirmedImageUrl) {
            const ctaRes = await sendImageCtaUrl(
              from,
              confirmedImageUrl,
              captionCard,
              subtleFooterUrl,
              "View Booking Pass",
              viewPassUrl,
              branch
            );
            if (ctaRes?.ok) return ctaRes;

            const imgRes = await sendImage(from, confirmedImageUrl, fullTextCard, branch);
            if (imgRes?.ok) return imgRes;
          }
          return await sendText(from, fullTextCard, branch);
        };

        await sendConfirmed();

        runInBackground(
          Promise.all([
            safeUpdateSession(activeSession?.id, {
              clinic_id: branch.clinic_id,
              location_id: branch.location_id,
              patient_name: patientName,
              patient_age: patientAge,
              patient_gender: patientGender,
              doctor_id: doctorId,
              doctor_name: confDoctorName,
              booking_stage: "confirmed",
              status: "booked",
              selected_slot: assignedSlot,
              slot_timestamp: bookingResult.scheduled_time,
              message_text: `Booking Confirmed: ${tokenDisplay} | ${scheduledDateStr} ${assignedSlot}`,
            }),
            logMessage(branch, phoneWithPlus, "bot", branch.branch_name, fullTextCard, undefined, doctorId),
          ])
        );

        const docDigitsRaw = String(docData?.phone || "").replace(/\D/g, "");
        if (docDigitsRaw.length >= 10) {
          const docWaNumber = docDigitsRaw.length === 10 ? `91${docDigitsRaw}` : docDigitsRaw;
          const docAlertMsg =
            `*New Booking*\n` +
            `Token: *${tokenDisplay}*\n` +
            `Patient: ${patientName} (${patientAge ?? "-"}y / ${patientGender ?? "-"})\n` +
            `Phone: ${phoneWithPlus}\n` +
            `Slot: ${scheduledDateStr} · ${assignedSlot}\n` +
            `Branch: ${confBranchName}`;
          runInBackground(
            sendText(docWaNumber, docAlertMsg, branch).then(() =>
              logMessage(branch, `+${docWaNumber}`, "bot", branch.branch_name, docAlertMsg, undefined, doctorId)
            )
          );
        }
        continue;
      }
    }

    return new Response(
      JSON.stringify({ status: "success", clinic: branch.clinic_name, branch: branch.branch_name }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  } catch (err: any) {
    console.error("Webhook processing handled:", err);
    return new Response(JSON.stringify({ status: "handled_with_error", error: err.message }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }
});
