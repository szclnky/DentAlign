import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Booking } from "@/components/booking";
import { PageHead } from "@/components/bits";
import { getAppointment } from "@/lib/appointments";
import { getUser, requireUser } from "@/lib/auth";
import { listDentists, listServices } from "@/lib/clinic";
import { addDays, clinicNow, formatDate, formatTime, isDate, MAX_DAYS_AHEAD } from "@/lib/dates";
import { getDb } from "@/lib/db";

export const metadata: Metadata = { title: "Book a visit" };
const UUID = /^[0-9a-f-]{36}$/i;
export default async function Book({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const raw = await searchParams;
  const p = Object.fromEntries(Object.entries(raw).filter((e): e is [string, string] => typeof e[1] === "string"));
  if (!(await getUser())) redirect(`/login?next=${encodeURIComponent(`/book${Object.keys(p).length ? `?${new URLSearchParams(p)}` : ""}`)}`);
  const user = await requireUser("patient");
  const db = await getDb();
  const [services, dentists] = [await listServices(db), await listDentists(db)];
  const today = clinicNow().date, last = addDays(today, MAX_DAYS_AHEAD);
  const moving = p.move && UUID.test(p.move) ? await getAppointment(db, p.move, user) : null;
  if (p.move && !moving?.canChange) redirect("/dashboard");
  const service = moving?.serviceId ?? services.find((s) => s.id === p.service)?.id;
  const initial = {
    service, dentist: moving?.dentistId ?? dentists.find((d) => d.id === p.dentist && (!service || d.serviceIds.includes(service)))?.id,
    date: p.date && isDate(p.date) && p.date >= today && p.date <= last ? p.date : undefined, time: p.time,
  };
  return (
    <>
      <PageHead title={moving ? "Choose a new time" : "Book a visit"} />
      <Booking key={JSON.stringify(initial)} services={services} dentists={dentists.map(({ id, name, bio, serviceIds }) => ({ id, name, bio, serviceIds }))} today={today} last={last} initial={initial}
        moving={moving ? { id: moving.id, label: `${moving.service}, ${formatDate(moving.date)} at ${formatTime(moving.time)}` } : undefined} />
    </>
  );
}
