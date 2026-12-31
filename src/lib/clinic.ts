import type { Db, Queryable } from "./db";
import { addDays, clinicNow, formatTime, isDate, toTime } from "./dates";
import { audit, UserError } from "./appointments";

export type Service = { id: string; name: string; description: string; duration: number };
export type Hours = { weekday: number; start: number; end: number };
export type Dentist = { id: string; name: string; bio: string; serviceIds: string[]; hours: Hours[]; timeOff: { id: string; from: string; to: string; reason: string }[] };
export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export const listServices = (q: Queryable) =>
  q.query<Service>("select id, name, description, duration_min as duration from services where active order by name");

export async function listDentists(q: Queryable): Promise<Dentist[]> {
  const rows = await q.query<Omit<Dentist, "serviceIds" | "hours" | "timeOff">>("select id, name, bio from dentists where active order by name");
  const links = await q.query<{ d: string; s: string }>("select dentist_id as d, service_id as s from dentist_services");
  const hours = await q.query<Hours & { d: string }>(`select dentist_id as d, weekday, start_min as start, end_min as "end" from dentist_hours order by weekday`);
  const off = await q.query<{ d: string; id: string; from: string; to: string; reason: string }>(
    `select dentist_id as d, id, from_date::text as "from", to_date::text as "to", reason from dentist_time_off where to_date >= $1::date order by from_date`, [clinicNow().date]);
  return rows.map((r) => ({
    ...r, serviceIds: links.filter((l) => l.d === r.id).map((l) => l.s),
    hours: hours.filter((h) => h.d === r.id).map(({ weekday, start, end }) => ({ weekday, start, end })),
    timeOff: off.filter((o) => o.d === r.id).map(({ id, from, to, reason }) => ({ id, from, to, reason })),
  }));
}

export async function saveService(db: Db, actor: string, o: { id?: string; name: string; description: string; duration: number }) {
  try {
    await db.tx(async (q) => {
      if (o.id) await q.query("update services set name = $2, description = $3, duration_min = $4 where id = $1 and active", [o.id, o.name, o.description, o.duration]);
      else {
        const [{ id }] = await q.query<{ id: string }>("insert into services (name, description, duration_min) values ($1, $2, $3) returning id", [o.name, o.description, o.duration]);
        // As in the original demo, every dentist offers a new service until the clinic says otherwise.
        await q.query("insert into dentist_services select id, $1::uuid from dentists where active", [id]);
      }
      await audit(q, actor, o.id ? "Service updated" : "Service added", o.name);
    });
  } catch (e) {
    if ((e as { code?: string }).code === "23505") throw new UserError("A service with that name already exists.");
    throw e;
  }
}

/** Removing only hides a service or dentist, so past appointments keep their details. */
async function deactivate(db: Db, actor: string, table: "services" | "dentists", id: string) {
  await db.tx(async (q) => {
    const col = table === "services" ? "service_id" : "dentist_id";
    const [{ n }] = await q.query<{ n: number }>(`select count(*)::int as n from appointments where ${col} = $1 and status in ('pending', 'approved') and starts_at > now()`, [id]);
    if (n) throw new UserError(`${n} upcoming appointment${n > 1 ? "s use" : " uses"} this. Cancel or complete ${n > 1 ? "them" : "it"} first.`);
    const [r] = await q.query<{ name: string }>(`update ${table} set active = false where id = $1 and active returning name`, [id]);
    if (r) await audit(q, actor, table === "services" ? "Service removed" : "Dentist removed", r.name);
  });
}
export const removeService = (db: Db, actor: string, id: string) => deactivate(db, actor, "services", id);
export const removeDentist = (db: Db, actor: string, id: string) => deactivate(db, actor, "dentists", id);

export async function saveDentist(db: Db, actor: string, o: { id?: string; name: string; bio: string; serviceIds: string[]; hours: Hours[] }) {
  if (o.hours.some((h) => h.end <= h.start)) throw new UserError("Closing time must be after opening time.");
  await db.tx(async (q) => {
    let id = o.id;
    if (id) await q.query("update dentists set name = $2, bio = $3 where id = $1", [id, o.name, o.bio]);
    else [{ id }] = await q.query<{ id: string }>("insert into dentists (name, bio) values ($1, $2) returning id", [o.name, o.bio]);
    await q.query("delete from dentist_services where dentist_id = $1", [id]);
    await q.query("insert into dentist_services select $1::uuid, id from services where id = any($2::uuid[])", [id, o.serviceIds]);
    await q.query("delete from dentist_hours where dentist_id = $1", [id]);
    for (const h of o.hours) await q.query("insert into dentist_hours values ($1, $2, $3, $4)", [id, h.weekday, h.start, h.end]);
    await audit(q, actor, o.id ? "Dentist updated" : "Dentist added", o.name);
  });
}

export async function addTimeOff(db: Db, actor: string, o: { dentistId: string; from: string; to: string; reason: string }) {
  if (!isDate(o.from) || !isDate(o.to) || o.to < o.from) throw new UserError("Choose an end date on or after the start date.");
  await db.query("insert into dentist_time_off (dentist_id, from_date, to_date, reason) values ($1, $2::date, $3::date, $4)", [o.dentistId, o.from, o.to, o.reason]);
  await audit(db, actor, "Time off added", `${o.from} to ${o.to}`);
  const [{ n }] = await db.query<{ n: number }>(
    `select count(*)::int as n from appointments where dentist_id = $1 and status in ('pending', 'approved') and starts_at > now()
     and (starts_at at time zone 'Asia/Manila')::date between $2::date and $3::date`, [o.dentistId, o.from, o.to]);
  return n;
}

export async function removeTimeOff(db: Db, actor: string, id: string) {
  await db.query("delete from dentist_time_off where id = $1", [id]);
  await audit(db, actor, "Time off removed", "");
}

/** Always-current facts for the assistant, so it never relies on an outdated document. */
export async function liveFacts(q: Queryable): Promise<{ title: string; content: string }[]> {
  const [services, dentists] = [await listServices(q), await listDentists(q)];
  const span = (h: Hours) => `${formatTime(toTime(h.start))} to ${formatTime(toTime(h.end))}`;
  const byDay = WEEKDAYS.map((name, weekday) => {
    const hs = dentists.flatMap((d) => d.hours.filter((h) => h.weekday === weekday));
    return hs.length ? `${name}: ${span({ weekday, start: Math.min(...hs.map((h) => h.start)), end: Math.max(...hs.map((h) => h.end)) })}` : `${name}: closed`;
  });
  const today = clinicNow().date;
  return [
    { title: "Services", content: `The dental services this clinic offers:\n${services.map((s) => `- ${s.name}, about ${s.duration} minutes. ${s.description}`).join("\n")}` },
    { title: "Dentists", content: `The dentists at this clinic:\n${dentists.map((d) => `- ${d.name}. ${d.bio} Offers: ${services.filter((s) => d.serviceIds.includes(s.id)).map((s) => s.name).join(", ") || "no services yet"}.`).join("\n")}` },
    { title: "Opening hours", content: `Clinic opening hours, the days and times we are open (Philippine time):\n${byDay.join("\n")}\nOnline bookings start between 9:00 AM and 4:00 PM, up to ${addDays(today, 90)}.` },
  ];
}
