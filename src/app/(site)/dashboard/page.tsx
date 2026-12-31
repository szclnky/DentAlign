import type { Metadata } from "next";
import Link from "next/link";
import { PageHead } from "@/components/bits";
import { Visits } from "@/components/visits";
import { listForPatient } from "@/lib/appointments";
import { requireUser } from "@/lib/auth";
import { formatDate, formatTime } from "@/lib/dates";
import { getDb } from "@/lib/db";

export const metadata: Metadata = { title: "My visits" };
export default async function Dashboard() {
  const user = await requireUser("patient");
  const all = (await listForPatient(await getDb(), user.id)).map(({ id, service, dentist, date, time, status, past }) => ({ id, service, dentist, date, time, status, past }));
  const upcoming = all.filter((a) => !a.past && (a.status === "pending" || a.status === "approved"));
  const history = all.filter((a) => !upcoming.includes(a)).reverse();
  const next = upcoming.find((a) => a.status === "approved");
  return (
    <>
      <PageHead title={`Hello, ${user.name.split(" ")[0]}`} sub={next ? `Your next approved visit is ${formatDate(next.date)} at ${formatTime(next.time)}.` : upcoming.length ? "The clinic is reviewing your request." : "You have nothing booked."}>
        <Link href="/book" className="btn btn-primary">Book a visit</Link>
      </PageHead>
      <Visits upcoming={upcoming} history={history} />
    </>
  );
}
