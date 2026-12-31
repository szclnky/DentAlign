import { setStatus } from "@/app/actions";
import type { Appointment } from "@/lib/appointments";
import { formatDate, formatTime } from "@/lib/dates";
import { StatusBadge } from "./bits";
import { ActionButton, Confirm } from "./ui";

export function AdminVisit({ a }: { a: Appointment }) {
  const what = `${a.patient}: ${a.service} on ${formatDate(a.date)} at ${formatTime(a.time)}`;
  return (
    <li className="panel flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
      <div className="min-w-0"><p className="flex flex-wrap items-center gap-x-3 gap-y-1"><strong className="font-display text-lg">{a.patient}</strong><StatusBadge status={a.status} /></p>
        <p>{formatDate(a.date, "short")} at {formatTime(a.time)}, {a.service}</p><p className="text-soft">{a.dentist}, {a.duration} min</p>
        {a.notes && <p className="mt-1 break-words">Note: {a.notes}</p>}{a.cancelReason && <p className="mt-1 break-words text-soft">Reason: {a.cancelReason}</p>}</div>
      <div className="flex flex-wrap gap-2">
        {a.status === "pending" && !a.past && <ActionButton action={setStatus} values={{ id: a.id, to: "approved" }} busy="Approving…">Approve</ActionButton>}
        {a.status === "approved" && a.past && <ActionButton action={setStatus} values={{ id: a.id, to: "completed" }}>Mark completed</ActionButton>}
        {(a.status === "pending" || a.status === "approved") && <Confirm label={a.status === "pending" ? "Decline this request?" : "Cancel this visit?"} trigger={a.status === "pending" ? "Decline" : "Cancel"} submit={a.status === "pending" ? "Decline request" : "Cancel visit"} reason="Reason, shown to the patient (optional)" action={setStatus} values={{ id: a.id, to: "cancelled" }} body={what} />}
      </div>
    </li>
  );
}
