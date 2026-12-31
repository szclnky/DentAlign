"use client";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { book, reschedule } from "@/app/actions";
import { addDays, formatDate, formatTime } from "@/lib/dates";
import type { Slot } from "@/lib/slots";
import { Arch } from "./arch";
import { ActionForm, Field, Submit } from "./ui";

type Day = { date: string; slots: Slot[] };
type Props = {
  services: { id: string; name: string; description: string; duration: number }[]; dentists: { id: string; name: string; bio: string; serviceIds: string[] }[];
  today: string; last: string; initial: { service?: string; dentist?: string; date?: string; time?: string }; moving?: { id: string; label: string };
};

export function Booking({ services, dentists, today, last, initial, moving }: Props) {
  const [service, setService] = useState(initial.service ?? "");
  const [dentist, setDentist] = useState(initial.dentist ?? "");
  const [week, setWeek] = useState(initial.date ?? today);
  const [date, setDate] = useState(initial.date ?? "");
  const [time, setTime] = useState(initial.time ?? "");
  const [loaded, setLoaded] = useState<{ key: string; days?: Day[]; error?: boolean }>({ key: "" });
  const [tries, setTries] = useState(0);

  const offered = dentists.filter((d) => d.serviceIds.includes(service));
  const who = offered.find((d) => d.id === dentist);
  const what = services.find((s) => s.id === service);
  const key = who && what ? `${service}|${dentist}|${week}|${tries}` : "";

  useEffect(() => {
    if (!key) return;
    const stop = new AbortController();
    const q = new URLSearchParams({ service, dentist, from: week, ...(moving ? { ignore: moving.id } : {}) });
    fetch(`/api/availability?${q}`, { signal: stop.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(({ days }: { days: Day[] }) => {
        setLoaded({ key, days });
        // Open the first day with room unless a day in this week is already chosen.
        setDate((d) => (days.some((x) => x.date === d) ? d : (days.find((x) => x.slots.some((s) => s.available))?.date ?? "")));
      })
      .catch(() => { if (!stop.signal.aborted) setLoaded({ key, error: true }); });
    return () => stop.abort();
  }, [key, service, dentist, week, moving]);

  const ready = loaded.key === key;
  const days = ready ? loaded.days : undefined;
  const day = days?.find((d) => d.date === date);
  // A time only counts while it is still open for the current choices.
  const chosen = day?.slots.find((s) => s.time === time && s.available)?.time ?? "";
  const pickService = (id: string) => {
    setService(id);
    const can = dentists.filter((d) => d.serviceIds.includes(id));
    if (!can.some((d) => d.id === dentist)) setDentist(can.length === 1 ? can[0].id : "");
  };
  const retry = useCallback(() => setTries((n) => n + 1), []);

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="space-y-6">
        {!moving && (
          <fieldset className="panel"><legend className="sr-only">Service</legend><h2 className="mb-3" aria-hidden>Service</h2>
            {services.length ? <div className="grid gap-2.5 sm:grid-cols-2">
              {services.map((s) => (
                <label key={s.id} className="choice"><input type="radio" name="s" checked={service === s.id} onChange={() => pickService(s.id)} />
                  <span className="flex justify-between gap-3 font-semibold"><span>{s.name}</span><span className="shrink-0 font-medium text-soft">{s.duration} min</span></span>
                  {s.description && <span className="mt-0.5 block text-[0.9375rem] text-soft">{s.description}</span>}
                </label>
              ))}
            </div> : <p className="text-soft">The clinic hasn&apos;t listed any services yet.</p>}
          </fieldset>
        )}
        <fieldset className="panel"><legend className="sr-only">Dentist</legend><h2 className="mb-3" aria-hidden>Dentist</h2>
          {!service ? <p className="text-soft">Choose a service to see who offers it.</p> : offered.length ? (
            <div className="grid gap-2.5 sm:grid-cols-2">
              {offered.map((d) => (
                <label key={d.id} className="choice"><input type="radio" name="d" checked={dentist === d.id} onChange={() => setDentist(d.id)} />
                  <span className="font-semibold">{d.name}</span>{d.bio && <span className="block text-[0.9375rem] text-soft">{d.bio}</span>}
                </label>
              ))}
            </div>
          ) : <p className="text-soft">No dentist offers this service right now. Choose another service.</p>}
        </fieldset>
        <section className="panel" aria-label="Day and time">
          <div className="mb-3 flex items-center justify-between gap-3"><h2>Day and time</h2>
            {key && <div className="flex gap-1">
              <button type="button" className="btn btn-quiet btn-small" aria-label="Earlier days" disabled={week <= today} onClick={() => setWeek((w) => { const p = addDays(w, -7); return p < today ? today : p; })}><ChevronLeft className="size-5" aria-hidden /></button>
              <button type="button" className="btn btn-quiet btn-small" aria-label="Later days" disabled={addDays(week, 7) > last} onClick={() => setWeek((w) => addDays(w, 7))}><ChevronRight className="size-5" aria-hidden /></button>
            </div>}
          </div>
          {!key ? <p className="text-soft">Choose a service and dentist to see open times.</p>
            : ready && loaded.error ? <div role="alert"><p className="mb-3">Couldn&apos;t load open times.</p><button type="button" className="btn btn-quiet" onClick={retry}>Try again</button></div>
            : !days ? <div role="status" aria-label="Loading open times"><div className="skeleton h-20" /><div className="skeleton mx-auto mt-5 aspect-square max-w-sm" /></div>
            : <>
              <div role="group" aria-label="Day" className="grid grid-cols-4 gap-2 sm:grid-cols-7">
                {days.map((d) => {
                  const open = d.slots.filter((s) => s.available).length;
                  return (
                    <button key={d.date} type="button" disabled={!open} aria-pressed={d.date === date} onClick={() => setDate(d.date)} aria-label={`${formatDate(d.date)}, ${open ? `${open} open` : "no open times"}`}
                      className="rounded-lg border border-[#a9c0c6] bg-white px-1 py-2 text-center leading-tight transition-colors hover:border-petrol disabled:border-line disabled:bg-mist disabled:text-soft aria-pressed:border-petrol aria-pressed:bg-petrol aria-pressed:text-white">
                      <span className="block text-sm">{formatDate(d.date, "short").split(",")[0]}</span><span className="block font-semibold">{formatDate(d.date, "short").split(", ")[1]}</span><span className="block text-sm">{open ? `${open} open` : d.slots.every((s) => s.reason === "closed") ? "Closed" : "Full"}</span>
                    </button>
                  );
                })}
              </div>
              {day ? <div className="rise mt-6" key={day.date}>
                <Arch slots={day.slots} value={chosen} onChange={setTime}>
                  <p aria-live="polite">{chosen ? <><span className="block font-display text-3xl font-bold">{formatTime(chosen)}</span><span className="text-soft">{formatDate(date, "short")}</span></> : <><span className="block font-display text-xl font-bold">{formatDate(date, "short")}</span><span className="text-soft">Pick a white tooth</span></>}</p>
                </Arch>
                <p className="mt-2 text-center text-[0.9375rem] text-soft">Morning starts at the lower left. Dashed teeth are taken. Philippine time.</p>
              </div> : <p className="mt-5 text-soft">No open times in these seven days. Try later days or another dentist.</p>}
            </>}
        </section>
      </div>
      <aside className="panel lg:sticky lg:top-24" aria-label="Review">
        <h2 className="mb-3">{moving ? "Review the new time" : "Review your request"}</h2>
        {moving && <p className="mb-3 text-soft">Moving {moving.label}. The current time is released when you send this.</p>}
        <dl className="mb-4 space-y-2.5">
          {[["Service", what && `${what.name}, ${what.duration} min`], ["Dentist", who?.name], ["Day", chosen && formatDate(date)], ["Time", chosen && formatTime(chosen)]].map(([k, v]) => (
            <div key={k as string}><dt className="text-[0.9375rem] text-soft">{k}</dt><dd className="font-semibold">{v || <span className="font-normal text-soft">Not chosen yet</span>}</dd></div>
          ))}
        </dl>
        <ActionForm action={async (f) => { const r = await (moving ? reschedule : book)(f); if (!r.ok) retry(); return r; }} className="space-y-4">
          {Object.entries({ serviceId: service, dentistId: dentist, date, time: chosen, ...(moving ? { id: moving.id } : {}) }).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
          {!moving && <Field as="textarea" label="Note for the clinic (optional)" name="notes" maxLength={500} hint="Avoid sensitive medical details." />}
          <Submit className="btn-primary w-full" busy="Sending…" disabled={!chosen}>Send request</Submit>
          <p className="text-[0.9375rem] text-soft">The clinic approves each request. You&apos;ll get a notification here.</p>
        </ActionForm>
      </aside>
    </div>
  );
}
