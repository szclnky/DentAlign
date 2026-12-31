import type { Metadata } from "next";
import { addTimeOff, removeDentist, removeTimeOff, saveDentist } from "@/app/actions";
import { Empty, PageHead } from "@/components/bits";
import { ActionButton, Confirm, Field, FormDialog } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { listDentists, listServices, WEEKDAYS, type Dentist, type Service } from "@/lib/clinic";
import { clinicNow, formatDate, formatTime, toTime } from "@/lib/dates";
import { getDb } from "@/lib/db";

export const metadata: Metadata = { title: "Dentists" };
const Fields = ({ d, services }: { d?: Dentist; services: Service[] }) => (
  <>
    {d && <input type="hidden" name="id" value={d.id} />}<Field label="Name" name="name" defaultValue={d?.name} /><Field as="textarea" label="About" name="bio" defaultValue={d?.bio} maxLength={400} />
    <fieldset><legend className="mb-1 font-semibold">Services offered</legend>{services.map((s) => <label key={s.id} className="flex min-h-10 items-center gap-3"><input type="checkbox" name="service" value={s.id} defaultChecked={d ? d.serviceIds.includes(s.id) : true} className="size-5 accent-petrol" />{s.name}</label>)}</fieldset>
    <fieldset><legend className="mb-1 font-semibold">Working days</legend>{WEEKDAYS.map((name, i) => { const h = d?.hours.find((x) => x.weekday === i); return (
      <div key={name} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-1"><label className="flex min-h-10 w-32 items-center gap-3"><input type="checkbox" name="day" value={i} defaultChecked={d ? !!h : true} className="size-5 accent-petrol" />{name}</label>
        <span className="flex items-center gap-2"><input className="input w-auto" type="time" name={`start-${i}`} aria-label={`${name} start`} defaultValue={toTime(h?.start ?? 540)} />to<input className="input w-auto" type="time" name={`end-${i}`} aria-label={`${name} end`} defaultValue={toTime(h?.end ?? 1020)} /></span></div>); })}</fieldset>
  </>
);
export default async function Dentists() {
  await requireUser("admin");
  const db = await getDb(), today = clinicNow().date;
  const [list, services] = [await listDentists(db), await listServices(db)];
  return (
    <>
      <PageHead title="Dentists" sub="Working hours and time off decide which times patients can book."><FormDialog label="Add a dentist" trigger="Add dentist" triggerClass="btn btn-primary" action={saveDentist} submit="Save dentist"><Fields services={services} /></FormDialog></PageHead>
      {list.length ? <ul className="grid gap-4">{list.map((d) => (
        <li key={d.id} className="panel"><div className="flex flex-wrap items-start justify-between gap-4"><div className="min-w-0"><h2>{d.name}</h2><p className="text-soft">{d.bio}</p></div>
          <div className="flex flex-wrap gap-2"><FormDialog label={`Edit ${d.name}`} trigger="Edit" triggerLabel={`Edit ${d.name}`} triggerClass="btn btn-quiet btn-small" action={saveDentist} submit="Save dentist"><Fields d={d} services={services} /></FormDialog>
            <FormDialog label={`Time off for ${d.name}`} trigger="Add time off" triggerLabel={`Add time off for ${d.name}`} triggerClass="btn btn-quiet btn-small" action={addTimeOff} submit="Add time off"><input type="hidden" name="dentistId" value={d.id} /><Field label="First day off" name="from" type="date" min={today} defaultValue={today} /><Field label="Last day off" name="to" type="date" min={today} defaultValue={today} /><Field label="Reason (optional, only the clinic sees it)" name="reason" maxLength={120} /></FormDialog>
            <Confirm label={`Remove ${d.name}?`} trigger="Remove" triggerLabel={`Remove ${d.name}`} submit="Remove dentist" action={removeDentist} values={{ id: d.id }} body="Patients won't be able to book them. Past visits keep their details." /></div></div>
          <dl className="mt-4 grid gap-x-8 gap-y-3 sm:grid-cols-2"><div><dt className="font-semibold">Services</dt><dd className="text-soft">{services.filter((s) => d.serviceIds.includes(s.id)).map((s) => s.name).join(", ") || "None, so patients can't book this dentist"}</dd></div>
            <div><dt className="font-semibold">Hours</dt><dd className="text-soft">{d.hours.length ? d.hours.map((h) => <span key={h.weekday} className="block">{WEEKDAYS[h.weekday]}: {formatTime(toTime(h.start))} to {formatTime(toTime(h.end))}</span>) : "No working days"}</dd></div></dl>
          {!!d.timeOff.length && <div className="mt-4"><h3 className="mb-1">Time off</h3><ul>{d.timeOff.map((t) => <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-line py-2"><span>{formatDate(t.from, "short")}{t.to !== t.from && ` to ${formatDate(t.to, "short")}`}{t.reason && `: ${t.reason}`}</span><ActionButton action={removeTimeOff} values={{ id: t.id }} className="btn-quiet btn-small">Remove</ActionButton></li>)}</ul></div>}</li>
      ))}</ul> : <Empty title="No dentists yet">Add one so patients can book.</Empty>}
    </>
  );
}
