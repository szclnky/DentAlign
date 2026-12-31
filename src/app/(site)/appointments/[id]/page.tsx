import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { setStatus } from "@/app/actions";
import { PageHead, StatusBadge } from "@/components/bits";
import { Confirm } from "@/components/ui";
import { CHANGE_NOTICE_HOURS, getAppointment } from "@/lib/appointments";
import { requireUser } from "@/lib/auth";
import { formatDate, formatStamp, formatTime } from "@/lib/dates";
import { getDb } from "@/lib/db";

export const metadata: Metadata = { title: "Visit details" };
const EXPLAIN = { pending: "The clinic has your request and hasn't reviewed it yet. This time is held for you.", approved: "The clinic has confirmed this visit.", completed: "This visit has taken place.", cancelled: "This visit won't take place." };
export default async function Details({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser("patient");
  const { id } = await params;
  const a = /^[0-9a-f-]{36}$/i.test(id) ? await getAppointment(await getDb(), id, user) : null;
  if (!a) notFound();
  const rows = [["Dentist", a.dentist], ["Length", `${a.duration} minutes`], ["Your note", a.notes || "None"], ["Requested", formatStamp(a.createdAt)], ...(a.status === "cancelled" ? [["Cancelled by", a.cancelledBy === "admin" ? "The clinic" : "You"], ["Reason", a.cancelReason || "None given"]] : [])];
  return (
    <div className="mx-auto max-w-2xl"><Link href="/dashboard" className="link">Back to my visits</Link>
      <div className="mt-3"><PageHead title={a.service} sub={`${formatDate(a.date)} at ${formatTime(a.time)}, Philippine time`} /></div>
      <div className="panel"><div className="mb-5 flex flex-wrap items-center gap-3"><StatusBadge status={a.status} /><p>{EXPLAIN[a.status]}</p></div>
        <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-[8rem_1fr]">{rows.map(([k, v]) => <div key={k} className="contents"><dt className="text-soft">{k}</dt><dd className="break-words font-medium">{v}</dd></div>)}</dl>
        {a.canChange ? <div className="mt-6 flex flex-wrap gap-2 border-t border-line pt-5"><Link href={`/book?move=${a.id}`} className="btn btn-quiet">Reschedule</Link>
          <Confirm label="Cancel this visit?" triggerClass="btn btn-danger" trigger="Cancel visit" submit="Cancel visit" busy="Cancelling…" reason="Reason (optional)" action={setStatus} values={{ id: a.id, to: "cancelled" }} body={`${a.service} on ${formatDate(a.date)} at ${formatTime(a.time)}. Someone else can then book this time.`} /></div>
          : a.status === "approved" && !a.past && <p className="mt-6 border-t border-line pt-5 text-soft">This visit is less than {CHANGE_NOTICE_HOURS} hours away, so it can&apos;t be changed online. Please contact the clinic.</p>}
      </div></div>
  );
}
