import Link from "next/link";
import { HeroArch } from "@/components/hero";
import { loadAvailability } from "@/lib/appointments";
import { getUser } from "@/lib/auth";
import { listDentists, listServices } from "@/lib/clinic";
import { addDays, clinicNow } from "@/lib/dates";
import { getDb } from "@/lib/db";

export default async function Home() {
  const db = await getDb();
  const [user, services, dentists] = [await getUser(), await listServices(db), await listDentists(db)];
  const today = clinicNow().date;
  const quick = services.find((s) => /check/i.test(s.name)) ?? services[0];
  const days = quick ? await loadAvailability(db, { serviceId: quick.id, from: today, to: addDays(today, 7) }) : [];
  // Show the first day with a good choice of times.
  const day = days.find((d) => d.slots.filter((s) => s.available).length >= 5) ?? days.find((d) => d.slots.some((s) => s.available));
  return (
    <>
      <section className="grid items-center gap-8 lg:grid-cols-[1fr_1.05fr] lg:gap-12">
        <div>
          <h1 className="text-[clamp(2.5rem,1.6rem+4vw,4.25rem)] leading-[1.02] tracking-tight">Choose a tooth, book a time.</h1>
          <p className="mt-5 max-w-[46ch] text-lg text-soft">Each tooth is a start time at the clinic. Pick a white one, check the details and send your request.</p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link href={user ? "/book" : "/register?next=/book"} className="btn btn-primary">{user ? "Book a visit" : "Create account"}</Link>
            <Link href="/assistant" className="btn btn-quiet">Ask the assistant</Link>
          </div>
        </div>
        {day && quick ? <HeroArch day={day} service={{ id: quick.id, name: quick.name }} /> : <p className="panel text-soft">No open times this week. Please check back soon.</p>}
      </section>
      <section className="mt-16 sm:mt-20"><h2 className="mb-4 text-2xl">Services</h2>
        <ul className="divide-y divide-line border-y border-line">
          {services.map((s) => (
            <li key={s.id}><Link href={`/book?service=${s.id}`} className="group grid gap-x-6 py-4 sm:grid-cols-[16rem_1fr_auto] sm:items-baseline"><strong className="font-display text-lg group-hover:text-petrol">{s.name}</strong><span className="text-soft">{s.description}</span><span className="text-soft">{s.duration} min</span></Link></li>
          ))}
        </ul>
      </section>
      <section className="mt-14 grid gap-10 lg:grid-cols-2">
        <div><h2 className="mb-4 text-2xl">Dentists</h2><ul className="space-y-3">{dentists.map((d) => <li key={d.id} className="panel"><strong className="font-display text-lg">{d.name}</strong><p className="text-soft">{d.bio}</p><p className="mt-1">{services.filter((s) => d.serviceIds.includes(s.id)).map((s) => s.name).join(", ")}</p></li>)}</ul></div>
        <div><h2 className="mb-4 text-2xl">What happens after you book</h2>
          <ol className="space-y-4">{[["Your time is held", "The request is saved as Pending and nobody else can take that time."], ["The clinic reviews it", "You get a notification here when it is approved or declined."], ["Plans change", "Move or cancel online up to 24 hours before an approved visit."]].map(([t, d], i) => (
            <li key={t} className="flex gap-4"><span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-lg bg-gum font-display font-bold">{i + 1}</span><div><strong>{t}</strong><p className="text-soft">{d}</p></div></li>))}</ol>
        </div>
      </section>
    </>
  );
}
