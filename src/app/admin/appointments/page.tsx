import type { Metadata } from "next";
import Link from "next/link";
import { AdminVisit } from "@/components/admin-visit";
import { Empty, PageHead } from "@/components/bits";
import { searchAppointments } from "@/lib/appointments";
import { requireUser } from "@/lib/auth";
import { listDentists } from "@/lib/clinic";
import { isDate } from "@/lib/dates";
import { getDb } from "@/lib/db";

export const metadata: Metadata = { title: "Appointments" };
export default async function Appointments({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireUser("admin");
  const raw = await searchParams, db = await getDb();
  const p = { search: String(raw.search ?? "").slice(0, 100), status: ["pending", "approved", "completed", "cancelled"].includes(raw.status ?? "") ? raw.status! : "", from: isDate(String(raw.from)) ? raw.from! : "", to: isDate(String(raw.to)) ? raw.to! : "", dentist: /^[0-9a-f-]{36}$/i.test(raw.dentist ?? "") ? raw.dentist! : "", sort: String(raw.sort ?? "latest") };
  const page = Math.min(10_000, Math.max(1, Math.floor(Number(raw.page)) || 1));
  const [{ rows, total, pages }, dentists] = [await searchAppointments(db, { ...p, dentistId: p.dentist, page }), await listDentists(db)];
  const link = (n: number) => `?${new URLSearchParams({ ...Object.fromEntries(Object.entries(p).filter(([, v]) => v)), page: String(n) })}`;
  return (
    <>
      <PageHead title="Appointments" sub={`${total} found.`} />
      <form key={JSON.stringify(p)} className="panel mb-5 grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-6">
        <label className="font-semibold sm:col-span-2">Search<input className="input mt-1 font-normal" type="search" name="search" defaultValue={p.search} placeholder="Patient, email, service or dentist" /></label>
        <label className="font-semibold">Status<select className="input mt-1 font-normal" name="status" defaultValue={p.status}><option value="">All</option><option value="pending">Pending</option><option value="approved">Approved</option><option value="completed">Completed</option><option value="cancelled">Cancelled</option></select></label>
        <label className="font-semibold">Dentist<select className="input mt-1 font-normal" name="dentist" defaultValue={p.dentist}><option value="">All</option>{dentists.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
        <label className="font-semibold">From<input className="input mt-1 font-normal" type="date" name="from" defaultValue={p.from} /></label>
        <label className="font-semibold">To<input className="input mt-1 font-normal" type="date" name="to" defaultValue={p.to} /></label>
        <label className="font-semibold sm:col-span-2">Sort by<select className="input mt-1 font-normal" name="sort" defaultValue={p.sort}><option value="latest">Visit date, latest first</option><option value="soonest">Visit date, earliest first</option><option value="newest">Newest request</option><option value="patient">Patient name</option></select></label>
        <div className="flex gap-2 sm:col-span-2"><button className="btn btn-primary">Apply</button><Link href="/admin/appointments" className="btn btn-quiet">Clear</Link></div>
      </form>
      {rows.length ? <ul className="grid gap-3">{rows.map((a) => <AdminVisit key={a.id} a={a} />)}</ul> : <Empty title="Nothing matches">Change or clear the filters.</Empty>}
      {pages > 1 && <nav aria-label="Pages" className="mt-5 flex items-center justify-between gap-3">{page > 1 ? <Link className="btn btn-quiet" href={link(page - 1)}>Previous</Link> : <span />}<span>Page {page} of {pages}</span>{page < pages ? <Link className="btn btn-quiet" href={link(page + 1)}>Next</Link> : <span />}</nav>}
    </>
  );
}
