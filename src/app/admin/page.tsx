import type { Metadata } from "next";
import Link from "next/link";
import { AdminVisit } from "@/components/admin-visit";
import { Empty, PageHead } from "@/components/bits";
import { searchAppointments } from "@/lib/appointments";
import { requireUser } from "@/lib/auth";
import { addDays, clinicNow } from "@/lib/dates";
import { getDb } from "@/lib/db";

export const metadata: Metadata = { title: "Requests" };
export default async function Admin() {
  await requireUser("admin");
  const db = await getDb(), today = clinicNow().date;
  const pending = await searchAppointments(db, { status: "pending", sort: "soonest", size: 50 });
  const [s] = await db.query<{ today: number; week: number; finish: number; patients: number }>(
    `select count(*) filter (where d = $1::date and status in ('pending', 'approved', 'completed'))::int as today, count(*) filter (where d between $1::date and $2::date and status in ('pending', 'approved'))::int as week,
       count(*) filter (where starts_at <= now() and status = 'approved')::int as finish, (select count(*)::int from users where role = 'patient') as patients
     from (select *, (starts_at at time zone 'Asia/Manila')::date as d from appointments) a`, [today, addDays(today, 6)]);
  const stats = [["Visits today", s.today, `/admin/appointments?from=${today}&to=${today}&sort=soonest`], ["Next 7 days", s.week, "/admin/schedule"], ["To mark completed", s.finish, `/admin/appointments?status=approved&to=${today}&sort=soonest`], ["Patients", s.patients, "/admin/patients"]] as const;
  return (
    <>
      <PageHead title="Requests" sub={pending.total ? `${pending.total} waiting for your review, soonest first.` : "You're all caught up."} />
      <dl className="mb-8 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line lg:grid-cols-4">{stats.map(([k, v, href]) => <Link key={k} href={href} className="flex flex-col-reverse bg-white px-4 py-3 transition-colors hover:bg-[#e3f3f5]"><dt className="text-soft">{k}</dt><dd className="font-display text-3xl font-bold">{v}</dd></Link>)}</dl>
      {pending.rows.length ? <ul className="grid gap-3">{pending.rows.map((a) => <AdminVisit key={a.id} a={a} />)}</ul> : <Empty title="No requests waiting">New booking requests will appear here.</Empty>}
    </>
  );
}
