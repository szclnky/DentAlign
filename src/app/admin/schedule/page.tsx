import type { Metadata } from "next";
import Link from "next/link";
import { PageHead, StatusBadge } from "@/components/bits";
import { searchAppointments } from "@/lib/appointments";
import { requireUser } from "@/lib/auth";
import { listDentists } from "@/lib/clinic";
import { addDays, clinicNow, formatDate, formatTime, isDate, weekday } from "@/lib/dates";
import { getDb } from "@/lib/db";

export const metadata: Metadata = { title: "Schedule" };
export default async function Schedule({ searchParams }: { searchParams: Promise<{ week?: string; dentist?: string }> }) {
  await requireUser("admin");
  const p = await searchParams, db = await getDb(), today = clinicNow().date;
  const base = isDate(String(p.week)) ? p.week! : today, start = addDays(base, -((weekday(base) + 6) % 7)), end = addDays(start, 6);
  const dentists = await listDentists(db), dentist = dentists.find((d) => d.id === p.dentist);
  const { rows } = await searchAppointments(db, { from: start, to: end, dentistId: dentist?.id, sort: "soonest", size: 500 });
  const active = rows.filter((a) => a.status !== "cancelled");
  const link = (week: string, d = dentist?.id) => `?${new URLSearchParams({ week, ...(d ? { dentist: d } : {}) })}`;
  return (
    <>
      <PageHead title="Schedule" sub={`${formatDate(start, "short")} to ${formatDate(end, "short")}`}><Link className="btn btn-quiet btn-small" href={link(addDays(start, -7))}>Previous week</Link><Link className="btn btn-quiet btn-small" href={link(today)}>This week</Link><Link className="btn btn-quiet btn-small" href={link(addDays(start, 7))}>Next week</Link></PageHead>
      <nav aria-label="Dentist" className="mb-4 flex flex-wrap gap-2">{[{ id: "", name: "All dentists" }, ...dentists].map((d) => <Link key={d.id} href={link(start, d.id)} aria-current={(dentist?.id ?? "") === d.id ? "true" : undefined} className="btn btn-quiet btn-small aria-[current]:border-petrol aria-[current]:bg-petrol aria-[current]:text-white">{d.name}</Link>)}</nav>
      <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-7">
        {Array.from({ length: 7 }, (_, i) => addDays(start, i)).map((date) => {
          const list = active.filter((a) => a.date === date), away = dentists.filter((d) => (!dentist || d.id === dentist.id) && d.timeOff.some((t) => t.from <= date && t.to >= date));
          return (
            <li key={date} className={`rounded-xl border bg-white p-3 ${date === today ? "border-petrol" : "border-line"}`}><h2 className="mb-2 text-base">{formatDate(date, "short")}{date === today && <span className="font-medium text-petrol"> Today</span>}</h2>
              {away.map((d) => <p key={d.id} className="mb-2 rounded-md bg-gum-soft px-2 py-1 text-[0.9375rem]">{d.name} is off</p>)}
              {list.length ? <ul className="space-y-2">{list.map((a) => <li key={a.id}><Link href={`/admin/appointments?${new URLSearchParams({ search: a.patient, from: date, to: date })}`} className="block rounded-lg bg-mist p-2 text-[0.9375rem] leading-snug hover:bg-[#d5edf0]"><strong className="block">{formatTime(a.time)}</strong>{a.patient}<span className="block text-soft">{a.service}</span>{!dentist && <span className="block text-soft">{a.dentist}</span>}<span className="mt-1 block"><StatusBadge status={a.status} /></span></Link></li>)}</ul> : <p className="text-[0.9375rem] text-soft">No visits</p>}
            </li>);
        })}
      </ol>
    </>
  );
}
