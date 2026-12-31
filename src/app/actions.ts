"use server";
import { refresh } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { audit, changeStatus, createAppointment, rescheduleAppointment, UserError } from "@/lib/appointments";
import { AiError, aiMode, generateJson } from "@/lib/ai/provider";
import { deleteDocument, KB_CATEGORIES, listDocuments, saveDocument } from "@/lib/ai/knowledge";
import { clientIp, endSession, requireUser, startSession } from "@/lib/auth";
import * as clinic from "@/lib/clinic";
import { isDate, toMin } from "@/lib/dates";
import { getDb } from "@/lib/db";
import { getInsights } from "@/lib/insights";
import { hashPassword, verifyPassword } from "@/lib/password";
import { allow } from "@/lib/rate-limit";

export type Result = { ok: boolean; message?: string; fields?: Record<string, string>; redirect?: string; text?: string };

/** Runs an action, turning expected problems into messages and hiding everything else. */
async function run(fn: () => Promise<Omit<Result, "ok"> | void>): Promise<Result> {
  try {
    return { ok: true, ...(await fn()) };
  } catch (e) {
    unstable_rethrow(e);
    if (e instanceof UserError) return { ok: false, message: e.message };
    if (e instanceof z.ZodError) {
      const fields = Object.fromEntries(e.issues.map((i) => [String(i.path[0] ?? ""), i.message]).reverse());
      return { ok: false, message: "Check the highlighted fields.", fields };
    }
    console.error("Action failed:", e instanceof Error ? e.message : "unknown error");
    return { ok: false, message: "Something went wrong and nothing was saved. Try again." };
  }
}

const id = z.uuid("Make a selection.");
const text = (max: number) => z.string().trim().max(max, `Use up to ${max} characters.`).default("");
const name = z.string().trim().min(2, "Enter at least 2 characters.").max(80, "Use up to 80 characters.");
const email = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email, like you@example.com."));
const phone = z.string().trim().regex(/^\+?[\d\s()-]{7,20}$/, "Enter a valid phone number, like +63 912 345 6789.");
const password = z.string().min(10, "Use at least 10 characters.").max(128, "Use up to 128 characters.");
const read = <T extends z.ZodType>(schema: T, f: FormData): z.output<T> => schema.parse(Object.fromEntries(f));
const safeNext = (v: FormDataEntryValue | null) => (typeof v === "string" && /^\/(?![/\\])/.test(v) ? v : null);

// ---------- Accounts ----------
export async function register(f: FormData) {
  return run(async () => {
    const o = read(z.object({ name, email, phone, password, consent: z.literal("on", "Please agree so we can store your booking details.") }), f);
    const db = await getDb();
    if (!(await allow(db, `register:${await clientIp()}`, 10, 3600))) throw new UserError("Too many sign-ups from this connection. Try again in an hour.");
    const [u] = await db.query<{ id: string }>(
      "insert into users (name, email, phone, password_hash) values ($1, $2, $3, $4) on conflict (email) do nothing returning id", [o.name, o.email, o.phone, await hashPassword(o.password)]);
    if (!u) return Promise.reject(new z.ZodError([{ code: "custom", path: ["email"], message: "This email already has an account. Sign in instead.", input: o.email }]));
    await startSession(u.id);
    return { message: "Account created.", redirect: safeNext(f.get("next")) ?? "/dashboard" };
  });
}

let dummy: Promise<string> | undefined;
export async function login(f: FormData) {
  return run(async () => {
    const o = read(z.object({ email, password: z.string().min(1, "Enter your password.").max(128) }), f);
    const db = await getDb();
    const ip = await clientIp();
    if (!(await allow(db, `login:${ip}`, 30, 900)) || !(await allow(db, `login:${ip}:${o.email}`, 8, 900))) throw new UserError("Too many attempts. Wait 15 minutes, then try again.");
    const [u] = await db.query<{ id: string; password_hash: string; role: string }>("select id, password_hash, role from users where email = $1", [o.email]);
    // Do the same work for unknown emails so response times don't reveal who has an account.
    const good = await verifyPassword(o.password, u?.password_hash ?? (await (dummy ??= hashPassword("unused"))));
    if (!u || !good) throw new UserError("That email and password don't match. Check both and try again.");
    await db.query("delete from rate_limits where key = $1", [`login:${ip}:${o.email}`]); // Only failed attempts should add up.
    await startSession(u.id);
    return { redirect: u.role === "admin" ? "/admin" : (safeNext(f.get("next")) ?? "/dashboard") };
  });
}

export async function logout() {
  return run(async () => { await endSession(); return { message: "Signed out.", redirect: "/" }; });
}

export async function updateProfile(f: FormData) {
  return run(async () => {
    const user = await requireUser();
    const o = read(z.object({ name, phone }), f);
    await (await getDb()).query("update users set name = $2, phone = $3 where id = $1", [user.id, o.name, o.phone]);
    refresh();
    return { message: "Profile saved." };
  });
}

async function confirmPassword(userId: string, given: string) {
  const db = await getDb();
  if (!(await allow(db, `confirm:${userId}`, 8, 900))) throw new UserError("Too many attempts. Wait 15 minutes, then try again.");
  const [u] = await db.query<{ password_hash: string }>("select password_hash from users where id = $1", [userId]);
  if (!(await verifyPassword(given, u.password_hash))) throw new UserError("Your current password isn't right.");
}

export async function changePassword(f: FormData) {
  return run(async () => {
    const user = await requireUser();
    const o = read(z.object({ current: z.string().min(1, "Enter your current password.").max(128), password }), f);
    await confirmPassword(user.id, o.current);
    const db = await getDb();
    await db.query("update users set password_hash = $2 where id = $1", [user.id, await hashPassword(o.password)]);
    await db.query("delete from sessions where user_id = $1", [user.id]);
    await startSession(user.id);
    return { message: "Password changed. Other devices were signed out." };
  });
}

export async function deleteAccount(f: FormData) {
  return run(async () => {
    const user = await requireUser("patient");
    await confirmPassword(user.id, String(f.get("current") ?? "").slice(0, 128));
    await (await getDb()).tx(async (q) => {
      await q.query("update appointments set status = 'cancelled', cancelled_by = 'patient' where user_id = $1 and status in ('pending', 'approved') and starts_at > now()", [user.id]);
      await q.query("update appointments set notes = '', cancel_reason = '' where user_id = $1", [user.id]);
      await q.query("update audit_log set detail = replace(detail, $1, 'Deleted account') where detail like $1 || ':%'", [user.name]);
      await q.query("delete from notifications where body like $1 || ':%'", [user.name]);
      await q.query("delete from users where id = $1", [user.id]);
    });
    await endSession();
    return { message: "Your account was deleted.", redirect: "/" };
  });
}

// ---------- Appointments ----------
const slot = z.object({ dentistId: id, date: z.string().refine(isDate, "Choose a date."), time: z.string().regex(/^\d{2}:\d{2}$/, "Choose a time.") });

export async function book(f: FormData) {
  return run(async () => {
    const user = await requireUser("patient");
    const o = read(slot.extend({ serviceId: id, notes: text(500) }), f);
    const created = await createAppointment(await getDb(), user.id, o);
    return { message: "Request sent. The clinic will review it.", redirect: `/appointments/${created}` };
  });
}
export async function reschedule(f: FormData) {
  return run(async () => {
    const user = await requireUser("patient");
    const o = read(slot.extend({ id }), f);
    await rescheduleAppointment(await getDb(), user, o.id, o);
    return { message: "New time requested. The clinic will review it.", redirect: `/appointments/${o.id}` };
  });
}
export async function setStatus(f: FormData) {
  return run(async () => {
    const user = await requireUser();
    const o = read(z.object({ id, to: z.enum(["approved", "cancelled", "completed"]), reason: text(300) }), f);
    await changeStatus(await getDb(), user, o.id, o.to, o.reason);
    refresh();
    return { message: { approved: "Appointment approved.", cancelled: "Appointment cancelled.", completed: "Visit marked as completed." }[o.to] };
  });
}
export async function readNotifications() {
  return run(async () => {
    const user = await requireUser();
    await (await getDb()).query("update notifications set read_at = now() where user_id = $1 and read_at is null", [user.id]);
    refresh();
    return { message: "All marked as read." };
  });
}
export async function clearChat() {
  return run(async () => {
    const user = await requireUser();
    await (await getDb()).query("delete from chat_messages where user_id = $1", [user.id]);
    return { message: "Conversation cleared." };
  });
}

// ---------- Administration ----------
export async function saveService(f: FormData) {
  return run(async () => {
    const admin = await requireUser("admin");
    const o = read(z.object({ id: id.optional(), name, description: text(400), duration: z.coerce.number("Enter the minutes.").int().min(15, "Use at least 15 minutes.").max(240, "Use up to 240 minutes.") }), f);
    await clinic.saveService(await getDb(), admin.id, o);
    refresh();
    return { message: "Service saved." };
  });
}
export async function removeService(f: FormData) {
  return run(async () => {
    const admin = await requireUser("admin");
    await clinic.removeService(await getDb(), admin.id, id.parse(f.get("id")));
    refresh();
    return { message: "Service removed." };
  });
}
export async function saveDentist(f: FormData) {
  return run(async () => {
    const admin = await requireUser("admin");
    const o = read(z.object({ id: id.optional(), name, bio: text(400) }), f);
    const time = z.string().regex(/^\d{2}:\d{2}$/, "Enter both times for each working day.");
    const hours = f.getAll("day").map((d) => ({
      weekday: z.coerce.number().int().min(0).max(6).parse(d), start: toMin(time.parse(f.get(`start-${d}`))), end: toMin(time.parse(f.get(`end-${d}`))),
    }));
    await clinic.saveDentist(await getDb(), admin.id, { ...o, serviceIds: z.array(id).parse(f.getAll("service")), hours });
    refresh();
    return { message: "Dentist saved." };
  });
}
export async function removeDentist(f: FormData) {
  return run(async () => {
    const admin = await requireUser("admin");
    await clinic.removeDentist(await getDb(), admin.id, id.parse(f.get("id")));
    refresh();
    return { message: "Dentist removed." };
  });
}
export async function addTimeOff(f: FormData) {
  return run(async () => {
    const admin = await requireUser("admin");
    const n = await clinic.addTimeOff(await getDb(), admin.id, read(z.object({ dentistId: id, from: z.string(), to: z.string(), reason: text(120) }), f));
    refresh();
    return { message: n ? `Time off added. ${n} existing appointment${n > 1 ? "s fall" : " falls"} on these dates, so review the schedule.` : "Time off added." };
  });
}
export async function removeTimeOff(f: FormData) {
  return run(async () => {
    const admin = await requireUser("admin");
    await clinic.removeTimeOff(await getDb(), admin.id, id.parse(f.get("id")));
    refresh();
    return { message: "Time off removed." };
  });
}
export async function saveKnowledge(f: FormData) {
  return run(async () => {
    const admin = await requireUser("admin");
    const o = read(z.object({ id: id.optional(), title: z.string().trim().min(2, "Enter a title.").max(120, "Use up to 120 characters."), category: z.enum(KB_CATEGORIES as [string, ...string[]]), content: z.string().trim().min(10, "Add at least 10 characters of text.") }), f);
    const indexed = await saveDocument(await getDb(), admin.id, o);
    refresh();
    return { message: indexed ? "Document saved. The assistant can use it now." : "Document saved. The AI service is unavailable, so only keyword search will find it for now." };
  });
}
export async function removeKnowledge(f: FormData) {
  return run(async () => {
    const admin = await requireUser("admin");
    await deleteDocument(await getDb(), admin.id, id.parse(f.get("id")));
    refresh();
    return { message: "Document removed." };
  });
}
export async function reindexKnowledge() {
  return run(async () => {
    const admin = await requireUser("admin");
    const db = await getDb();
    if (!(await allow(db, "reindex", 5, 3600))) throw new UserError("Search was rebuilt several times this hour. Try again later.");
    for (const d of await listDocuments(db)) if (d.indexed < d.chunks && !(await saveDocument(db, null, d))) throw new UserError("The AI service is unavailable, so search can't be rebuilt now. Try again later.");
    await audit(db, admin.id, "Knowledge search rebuilt", "");
    refresh();
    return { message: "Search rebuilt." };
  });
}
export async function summarizeInsights(f: FormData) {
  return run(async () => {
    await requireUser("admin");
    const o = read(z.object({ from: z.string().refine(isDate), to: z.string().refine(isDate), group: z.enum(["day", "week", "month"]) }), f);
    if (aiMode() !== "gemini") throw new UserError("AI summaries need a Gemini API key. The measured numbers on this page don't.");
    const db = await getDb();
    if (!(await allow(db, "ai:insights", 20, 86400)) || !(await allow(db, "ai:all", 200, 86400))) throw new UserError("Today's limit for AI summaries has been reached. Try again tomorrow.");
    try {
      const out = await generateJson(
        `You advise a dental clinic's administrator. The user message holds counts of appointments by visit date, with no patient details. Reply with JSON {"summary": string}: three to five short plain sentences. Say what stands out in service demand, busy times and cancellations, then give one or two practical suggestions. Use only these numbers, never invent any, and say so if there is too little data.`,
        [{ role: "user", content: JSON.stringify({ range: o, ...(await getInsights(db, o)) }) }]);
      return { text: z.object({ summary: z.string().min(1).max(3000) }).parse(out).summary };
    } catch (e) {
      if (e instanceof AiError || e instanceof z.ZodError) throw new UserError(e instanceof AiError && e.kind === "quota" ? "The free AI limit has been reached for now. Try again later." : "The AI service is unavailable right now. Try again later.");
      throw e;
    }
  });
}
