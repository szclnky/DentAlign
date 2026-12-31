"use client";
import Link from "next/link";
import { useState } from "react";
import { formatDate, formatTime } from "@/lib/dates";
import type { Slot } from "@/lib/slots";
import { Arch } from "./arch";

export function HeroArch({ day, service }: { day: { date: string; dentist: string; dentistId: string; slots: Slot[] }; service: { id: string; name: string } }) {
  const [time, setTime] = useState("");
  return (
    <Arch intro slots={day.slots} value={time} onChange={setTime}>
      <div>
        <p aria-live="polite"><span className="block font-display text-2xl font-bold">{time ? formatTime(time) : formatDate(day.date, "short")}</span><span className="block text-soft">{service.name}, {day.dentist}</span></p>
        {time ? <Link className="btn btn-primary btn-small rise mt-3" href={`/book?${new URLSearchParams({ service: service.id, dentist: day.dentistId, date: day.date, time })}`}>Book this time</Link>
          : <p className="mt-2 font-semibold">{day.slots.filter((s) => s.available).length} times open</p>}
      </div>
    </Arch>
  );
}
