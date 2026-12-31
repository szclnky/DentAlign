import type { Queryable } from "./db";
import { CLINIC_TZ } from "./dates";

const LOCAL = `(starts_at at time zone '${CLINIC_TZ}')`;
export type Point = { label: string; value: number };
export type Insights = {
  total: number; pending: number; approved: number; completed: number; cancelled: number; byPatient: number; byClinic: number;
  trend: Point[]; services: Point[]; hours: Point[]; weekdays: Point[];
};

/** Every number is counted from appointments whose visit date falls in the range. */
export async function getInsights(q: Queryable, o: { from: string; to: string; group: "day" | "week" | "month" }): Promise<Insights> {
  const p = [o.from, o.to];
  const range = `${LOCAL}::date between $1::date and $2::date`;
  const [t] = await q.query<Omit<Insights, "trend" | "services" | "hours" | "weekdays">>(
    `select count(*)::int as total, ${["pending", "approved", "completed", "cancelled"].map((s) => `count(*) filter (where status = '${s}')::int as ${s}`).join(", ")},
     count(*) filter (where cancelled_by = 'patient')::int as "byPatient", count(*) filter (where cancelled_by = 'admin')::int as "byClinic" from appointments where ${range}`, p);
  const trend = await q.query<Point>(
    `select g::date::text as label, count(a.id)::int as value
     from generate_series(date_trunc('${o.group}', $1::date::timestamp), $2::date::timestamp, interval '1 ${o.group}') g
     left join appointments a on date_trunc('${o.group}', a.starts_at at time zone '${CLINIC_TZ}') = g and (a.starts_at at time zone '${CLINIC_TZ}')::date between $1::date and $2::date
     group by g order by g`, p);
  const services = await q.query<Point>(
    `select s.name as label, count(*)::int as value from appointments a join services s on s.id = a.service_id where ${range} group by s.name order by value desc, label limit 8`, p);
  const hours = await q.query<Point>(
    `select to_char(make_time(h, 0, 0), 'FMHH12 AM') as label, (select count(*)::int from appointments where ${range} and extract(hour from ${LOCAL}) = h) as value from generate_series(9, 16) h order by h`, p);
  const weekdays = await q.query<Point>(
    `select n as label, (select count(*)::int from appointments where ${range} and extract(isodow from ${LOCAL}) = i) as value
     from unnest(array['Mon','Tue','Wed','Thu','Fri','Sat','Sun']) with ordinality as w(n, i) order by i`, p);
  return { ...t, trend, services, hours, weekdays };
}
