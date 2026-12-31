import type { Metadata } from "next";
import Link from "next/link";
import { Empty, PageHead } from "@/components/bits";
import { requireUser } from "@/lib/auth";
import { formatDate } from "@/lib/dates";
import { getDb } from "@/lib/db";

export const metadata: Metadata = { title: "Patients" };
export default async function Patients({ searchParams }: { searchParams: Promise<{ search?: string }> }) {
  await requireUser("admin");
  const search = String((await searchParams).search ?? "").slice(0, 100);
  const rows = await (await getDb()).query<{ id: string; name: string; email: string; phone: string; visits: number; upcoming: number; last: string | null }>(
    `select u.id, u.name, u.email, u.phone, count(a.id) filter (where a.status = 'completed')::int as visits, count(a.id) filter (where a.status in ('pending', 'approved') and a.starts_at > now())::int as upcoming,
       to_char(max(a.starts_at) filter (where a.status = 'completed') at time zone 'Asia/Manila', 'YYYY-MM-DD') as last
     from users u left join appointments a on a.user_id = u.id where u.role = 'patient' and ($1 = '' or u.name ilike $1 or u.email ilike $1 or u.phone ilike $1) group by u.id order by u.name limit 200`, [search ? `%${search.replace(/[\\%_]/g, "\\$&")}%` : ""]);
  return (
    <>
      <PageHead title="Patients" sub={`${rows.length}${rows.length === 200 ? "+" : ""} shown.`} />
      <form className="mb-5 flex max-w-xl gap-2"><label className="sr-only" htmlFor="q">Search patients</label><input id="q" className="input" type="search" name="search" defaultValue={search} placeholder="Name, email or phone" /><button className="btn btn-primary">Search</button></form>
      {rows.length ? <ul className="grid gap-3">{rows.map((u) => (
        <li key={u.id} className="panel grid items-center gap-x-6 gap-y-2 md:grid-cols-[1.4fr_1.4fr_auto]"><div className="min-w-0"><strong className="font-display text-lg">{u.name}</strong><p className="break-words text-soft">{u.email}<span className="block">{u.phone || "No phone"}</span></p></div>
          <p>{u.visits} completed, {u.upcoming} upcoming<span className="block text-soft">{u.last ? `Last visit ${formatDate(u.last, "short")}, ${u.last.slice(0, 4)}` : "No completed visits"}</span></p><Link className="btn btn-quiet btn-small" href={`/admin/appointments?${new URLSearchParams({ search: u.email })}`} aria-label={`Appointments for ${u.name}`}>Appointments</Link></li>
      ))}</ul> : <Empty title={search ? "No patients match" : "No patients yet"}>{search ? <Link href="/admin/patients" className="link">Clear the search</Link> : "People appear here when they create an account."}</Empty>}
    </>
  );
}
