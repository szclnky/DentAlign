"use client";
import { CalendarPlus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import type { Appointment } from "@/lib/appointments";
import { formatDate, formatTime } from "@/lib/dates";
import { Empty, StatusBadge } from "./bits";

export type Visit = Pick<Appointment, "id" | "service" | "dentist" | "date" | "time" | "status">;
export function Visits({ upcoming, history }: { upcoming: Visit[]; history: Visit[] }) {
  const [tab, setTab] = useState<"upcoming" | "history">("upcoming");
  const list = tab === "upcoming" ? upcoming : history;
  return (
    <section>
      <div role="group" aria-label="Show" className="mb-4 inline-flex rounded-xl border border-line bg-white p-1">
        {([["upcoming", "Upcoming", upcoming.length], ["history", "History", history.length]] as const).map(([k, label, n]) => (
          <button key={k} type="button" aria-pressed={tab === k} onClick={() => setTab(k)} className="min-h-10 rounded-lg px-4 font-semibold text-soft transition-colors hover:text-petrol aria-pressed:bg-petrol aria-pressed:text-white">{label} ({n})</button>
        ))}
      </div>
      {list.length ? <ul key={tab} className="rise grid gap-3">{list.map((a) => (
        <li key={a.id}><Link href={`/appointments/${a.id}`} className="panel flex flex-wrap items-center justify-between gap-3 transition-colors hover:border-petrol">
          <span><strong className="block font-display text-lg">{formatDate(a.date, "short")} at {formatTime(a.time)}</strong><span className="text-soft">{a.service} with {a.dentist}</span></span><StatusBadge status={a.status} /></Link></li>
      ))}</ul> : tab === "upcoming" ? <Empty title="No upcoming visits"><Link href="/book" className="btn btn-primary mt-3"><CalendarPlus className="size-5" aria-hidden />Book a visit</Link></Empty> : <Empty title="No past visits yet">Completed and cancelled visits will be listed here.</Empty>}
    </section>
  );
}
