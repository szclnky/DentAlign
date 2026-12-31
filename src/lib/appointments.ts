import type { Db, Queryable } from "./db";
import { addDays, CLINIC_TZ, clinicNow, formatDate, formatTime, isDate, MAX_DAYS_AHEAD, toMin, weekday } from "./dates";
import { buildSlots, type Slot } from "./slots";

export type Status = "pending" | "approved" | "cancelled" | "completed";
export type Actor = { id: string; role: "patient" | "admin" };
export type Appointment = {
  id: string; userId: string | null; patient: string; service: string; serviceId: string; dentist: string; dentistId: string;
  date: string; time: string; duration: number; status: Status; notes: string; cancelReason: string; cancelledBy: string | null;
  createdAt: Date; past: boolean; canChange: boolean;
};

/** A problem the person can act on. Its message is safe to show. */
export class UserError extends Error {}

export const CHANGE_NOTICE_HOURS = 24;
export const MAX_ACTIVE = 5;

const SELECT = `select a.id, a.user_id as "userId", coalesce(u.name, 'Deleted account') as patient,
  s.name as service, a.service_id as "serviceId", d.name as dentist, a.dentist_id as "dentistId",
  to_char(a.starts_at at time zone '${CLINIC_TZ}', 'YYYY-MM-DD') as date, to_char(a.starts_at at time zone '${CLINIC_TZ}', 'HH24:MI') as time,
  (extract(epoch from a.ends_at - a.starts_at) / 60)::int as duration, a.status, a.notes, a.cancel_reason as "cancelReason",
  a.cancelled_by as "cancelledBy", a.created_at as "createdAt", (a.starts_at <= now()) as past,
  ((a.status = 'pending' and a.starts_at > now()) or (a.status = 'approved' and a.starts_at > now() + interval '${CHANGE_NOTICE_HOURS} hours')) as "canChange"
  from appointments a join services s on s.id = a.service_id join dentists d on d.id = a.dentist_id left join users u on u.id = a.user_id`;

// ---------- Availability ----------
export type DayAvailability = { dentistId: string; dentist: string; date: string; slots: Slot[] };

export async function loadAvailability(
  q: Queryable, o: { serviceId: string; dentistId?: string; from: string; to: string; ignoreAppointment?: string },
): Promise<DayAvailability[]> {
  const now = clinicNow();
  const from = o.from < now.date ? now.date : o.from;
  const last = addDays(now.date, MAX_DAYS_AHEAD);
  const to = o.to > last ? last : o.to;
  if (from > to) return [];
  const [service] = await q.query<{ duration: number }>("select duration_min as duration from services where id = $1 and active", [o.serviceId]);
  if (!service) return [];
  const dentists = await q.query<{ id: string; name: string }>(
    `select d.id, d.name from dentists d join dentist_services ds on ds.dentist_id = d.id
     where ds.service_id = $1 and d.active and ($2::uuid is null or d.id = $2::uuid) order by d.name`, [o.serviceId, o.dentistId ?? null]);
  if (!dentists.length) return [];
  const ids = dentists.map((d) => d.id);
  const hours = await q.query<{ dentist_id: string; weekday: number; start: number; end: number }>(
    `select dentist_id, weekday, start_min as start, end_min as "end" from dentist_hours where dentist_id = any($1::uuid[])`, [ids]);
  const off = await q.query<{ dentist_id: string; f: string; t: string }>(
    `select dentist_id, from_date::text as f, to_date::text as t from dentist_time_off
     where dentist_id = any($1::uuid[]) and from_date <= $3::date and to_date >= $2::date`, [ids, from, to]);
  const busy = await q.query<{ dentist_id: string; date: string; start: string; minutes: number }>(
    `select dentist_id, to_char(starts_at at time zone '${CLINIC_TZ}', 'YYYY-MM-DD') as date, to_char(starts_at at time zone '${CLINIC_TZ}', 'HH24:MI') as start,
       (extract(epoch from ends_at - starts_at) / 60)::int as minutes
     from appointments where dentist_id = any($1::uuid[]) and status in ('pending', 'approved')
       and starts_at >= ($2::date)::timestamp at time zone '${CLINIC_TZ}' and starts_at < ($3::date + 1)::timestamp at time zone '${CLINIC_TZ}'
       and ($4::uuid is null or id <> $4::uuid)`, [ids, from, to, o.ignoreAppointment ?? null]);
  const out: DayAvailability[] = [];
  for (let date = from; date <= to; date = addDays(date, 1)) {
    for (const d of dentists) {
      const h = hours.find((x) => x.dentist_id === d.id && x.weekday === weekday(date));
      const away = off.some((x) => x.dentist_id === d.id && x.f <= date && x.t >= date);
      out.push({
        dentistId: d.id, dentist: d.name, date,
        slots: buildSlots({
          hours: h && !away ? { start: h.start, end: h.end } : null, duration: service.duration,
          busy: busy.filter((b) => b.dentist_id === d.id && b.date === date).map((b) => ({ start: toMin(b.start), end: toMin(b.start) + b.minutes })),
          nowMin: date === now.date ? now.minutes : null,
        }),
      });
    }
  }
  return out;
}

export type SlotOption = { serviceId: string; service: string; dentistId: string; dentist: string; date: string; time: string };

/** Finds real open times for the assistant. Falls back to the nearest later openings when the request is full. */
export async function suggestSlots(
  q: Queryable, o: { serviceId: string; dentistId?: string; from: string; to: string; timeFrom?: string; timeTo?: string; limit?: number },
): Promise<{ exact: boolean; options: SlotOption[] }> {
  const limit = o.limit ?? 4;
  const [service] = await q.query<{ name: string }>("select name from services where id = $1 and active", [o.serviceId]);
  if (!service) return { exact: true, options: [] };
  const pick = (days: DayAvailability[], lo: number, hi: number) => {
    const all = days.flatMap((d) => d.slots.filter((s) => s.available && toMin(s.time) >= lo && toMin(s.time) < hi)
      .map((s) => ({ serviceId: o.serviceId, service: service.name, dentistId: d.dentistId, dentist: d.dentist, date: d.date, time: s.time })));
    // Spread the suggestions: at most two per dentist per day.
    const seen = new Map<string, number>();
    return all.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)).filter((s) => {
      const k = s.date + s.dentistId, n = seen.get(k) ?? 0;
      seen.set(k, n + 1);
      return n < 2;
    }).slice(0, limit);
  };
  const lo = o.timeFrom ? toMin(o.timeFrom) : 0, hi = o.timeTo ? toMin(o.timeTo) : 1440;
  const exact = pick(await loadAvailability(q, o), lo, hi);
  if (exact.length) return { exact: true, options: exact };
  const wide = await loadAvailability(q, { serviceId: o.serviceId, dentistId: o.dentistId, from: o.from, to: addDays(o.to, 14) });
  const sameTime = pick(wide, lo, hi);
  return { exact: false, options: sameTime.length ? sameTime : pick(wide, 0, 1440) };
}

// ---------- Reading ----------
export const listForPatient = (q: Queryable, userId: string) =>
  q.query<Appointment>(`${SELECT} where a.user_id = $1 order by a.starts_at`, [userId]);

export async function getAppointment(q: Queryable, id: string, actor: Actor): Promise<Appointment | null> {
  const [a] = await q.query<Appointment>(`${SELECT} where a.id = $1 and ($2 = 'admin' or a.user_id = $3)`, [id, actor.role, actor.id]);
  return a ?? null;
}

export const PAGE_SIZE = 10;
export async function searchAppointments(
  q: Queryable, f: { search?: string; status?: string; from?: string; to?: string; dentistId?: string; sort?: string; page?: number; size?: number },
) {
  const order = { soonest: "a.starts_at asc", latest: "a.starts_at desc", newest: "a.created_at desc", patient: "patient asc, a.starts_at asc" }[f.sort ?? ""] ?? "a.starts_at desc";
  const size = f.size ?? PAGE_SIZE;
  const where = `where ($1 = '' or u.name ilike $1 or u.email ilike $1 or s.name ilike $1 or d.name ilike $1)
    and ($2 = '' or a.status = $2) and ($3::date is null or a.starts_at >= ($3::date)::timestamp at time zone '${CLINIC_TZ}')
    and ($4::date is null or a.starts_at < ($4::date + 1)::timestamp at time zone '${CLINIC_TZ}') and ($5::uuid is null or a.dentist_id = $5::uuid)`;
  const search = f.search ? `%${f.search.replace(/[\\%_]/g, "\\$&")}%` : "";
  const params = [search, f.status ?? "", f.from || null, f.to || null, f.dentistId || null];
  const rows = await q.query<Appointment>(`${SELECT} ${where} order by ${order}, a.id limit ${size} offset ${size * (Math.max(1, f.page ?? 1) - 1)}`, params);
  const [{ n }] = await q.query<{ n: number }>(
    `select count(*)::int as n from appointments a join services s on s.id = a.service_id join dentists d on d.id = a.dentist_id left join users u on u.id = a.user_id ${where}`, params);
  return { rows, total: n, pages: Math.max(1, Math.ceil(n / size)) };
}

// ---------- Changing ----------
const isConflict = (e: unknown) => (e as { code?: string })?.code === "23P01";
const TAKEN = "That time was just taken. Choose another time.";
const describe = (a: Pick<Appointment, "service" | "date" | "time">) => `${a.service} on ${formatDate(a.date)} at ${formatTime(a.time)}`;

export const notify = (q: Queryable, userId: string | null, title: string, body: string, link: string) =>
  userId ? q.query("insert into notifications (user_id, title, body, link) values ($1, $2, $3, $4)", [userId, title, body, link]) : Promise.resolve([]);
const notifyAdmins = (q: Queryable, title: string, body: string, link: string) =>
  q.query("insert into notifications (user_id, title, body, link) select id, $1, $2, $3 from users where role = 'admin'", [title, body, link]);
export const audit = (q: Queryable, actorId: string, action: string, detail: string) =>
  q.query("insert into audit_log (actor_id, action, detail) values ($1, $2, $3)", [actorId, action, detail]);

async function assertOpen(q: Queryable, o: { serviceId: string; dentistId: string; date: string; time: string; ignoreAppointment?: string }) {
  if (!isDate(o.date) || !/^\d{2}:\d{2}$/.test(o.time)) throw new UserError("Choose a valid date and time.");
  const [day] = await loadAvailability(q, { ...o, from: o.date, to: o.date });
  if (!day) throw new UserError("That dentist, service or date can't be booked. Check your choices.");
  const slot = day.slots.find((s) => s.time === o.time);
  if (!slot) throw new UserError("Choose one of the listed times.");
  if (!slot.available) throw new UserError(slot.reason === "past" ? "That time has already passed. Choose a later time." : slot.reason === "closed" ? "The dentist isn't available at that time. Choose another time." : TAKEN);
}

export async function createAppointment(
  db: Db, userId: string, o: { serviceId: string; dentistId: string; date: string; time: string; notes?: string },
): Promise<string> {
  try {
    return await db.tx(async (q) => {
      await q.query("select id from users where id = $1 for update", [userId]); // Makes the limit below reliable.
      const [{ n }] = await q.query<{ n: number }>(
        "select count(*)::int as n from appointments where user_id = $1 and status in ('pending', 'approved') and starts_at > now()", [userId]);
      if (n >= MAX_ACTIVE) throw new UserError(`You already have ${MAX_ACTIVE} upcoming appointments. Cancel one before booking another.`);
      await assertOpen(q, o);
      const [{ id }] = await q.query<{ id: string }>(
        `insert into appointments (user_id, service_id, dentist_id, starts_at, ends_at, notes)
         select $1::uuid, s.id, $3::uuid, t.at, t.at + make_interval(mins => s.duration_min), $6::text
         from services s, (select ($4::date + $5::time) at time zone '${CLINIC_TZ}' as at) t where s.id = $2 returning id`,
        [userId, o.serviceId, o.dentistId, o.date, o.time, (o.notes ?? "").slice(0, 500)]);
      const a = (await getAppointment(q, id, { id: userId, role: "patient" }))!;
      await notify(q, userId, "Request sent", `${describe(a)}. The clinic will review it.`, `/appointments/${id}`);
      await notifyAdmins(q, "New appointment request", `${a.patient}: ${describe(a)}.`, "/admin");
      return id;
    });
  } catch (e) {
    if (isConflict(e)) throw new UserError(TAKEN);
    throw e;
  }
}

/** Moves an appointment and returns it to Pending so the clinic can review the new time. */
export async function rescheduleAppointment(db: Db, actor: Actor, id: string, o: { dentistId: string; date: string; time: string }) {
  try {
    await db.tx(async (q) => {
      await q.query("select id from appointments where id = $1 for update", [id]);
      const a = await getAppointment(q, id, actor);
      if (!a) throw new UserError("Appointment not found.");
      if (!a.canChange) throw new UserError(`This appointment can't be moved online. Approved visits can be changed up to ${CHANGE_NOTICE_HOURS} hours before they start.`);
      if (a.date === o.date && a.time === o.time && a.dentistId === o.dentistId) throw new UserError("Choose a different time from the current one.");
      await assertOpen(q, { serviceId: a.serviceId, ...o, ignoreAppointment: id });
      await q.query(
        `update appointments a set dentist_id = $2, starts_at = t.at, ends_at = t.at + make_interval(mins => s.duration_min), status = 'pending', updated_at = now()
         from services s, (select ($3::date + $4::time) at time zone '${CLINIC_TZ}' as at) t where a.id = $1 and s.id = a.service_id`, [id, o.dentistId, o.date, o.time]);
      const b = (await getAppointment(q, id, actor))!;
      await notify(q, b.userId, "New time requested", `${describe(b)}. The clinic will review it.`, `/appointments/${id}`);
      await notifyAdmins(q, "Reschedule request", `${b.patient}: ${describe(b)}, moved from ${formatDate(a.date)} at ${formatTime(a.time)}.`, "/admin");
    });
  } catch (e) {
    if (isConflict(e)) throw new UserError(TAKEN);
    throw e;
  }
}

export async function changeStatus(db: Db, actor: Actor, id: string, to: "approved" | "cancelled" | "completed", reason = "") {
  await db.tx(async (q) => {
    await q.query("select id from appointments where id = $1 for update", [id]);
    const a = await getAppointment(q, id, actor);
    if (!a) throw new UserError("Appointment not found.");
    if (to !== "cancelled" && actor.role !== "admin") throw new UserError("Only the clinic can do that.");
    if (to === "approved") {
      if (a.status !== "pending") throw new UserError(`This request is already ${a.status}.`);
      // Hours or time off may have changed since the request was made.
      await assertOpen(q, { ...a, ignoreAppointment: id });
    } else if (to === "completed") {
      if (a.status !== "approved") throw new UserError("Only approved appointments can be completed.");
      if (!a.past) throw new UserError("You can mark this as completed once the visit has started.");
    } else {
      if (a.status !== "pending" && a.status !== "approved") throw new UserError(`This appointment is already ${a.status}.`);
      if (actor.role === "patient" && !a.canChange) throw new UserError(`Approved visits can be cancelled online up to ${CHANGE_NOTICE_HOURS} hours before they start.`);
    }
    await q.query(
      `update appointments set status = $2, cancel_reason = case when $2 = 'cancelled' then $3 else cancel_reason end,
       cancelled_by = case when $2 = 'cancelled' then $4 else cancelled_by end, updated_at = now() where id = $1`, [id, to, reason.slice(0, 300), actor.role]);
    if (actor.role === "admin") {
      const title = { approved: "Appointment approved", cancelled: a.status === "pending" ? "Request declined" : "Appointment cancelled", completed: "Visit completed" }[to];
      await notify(q, a.userId, title, `${describe(a)}.${reason ? ` Reason: ${reason.slice(0, 300)}` : ""}`, `/appointments/${id}`);
      await audit(q, actor.id, title, `${a.patient}: ${describe(a)} with ${a.dentist}`);
    } else await notifyAdmins(q, "Cancelled by patient", `${a.patient}: ${describe(a)}.`, "/admin/appointments");
  });
}
