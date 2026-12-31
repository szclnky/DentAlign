import type { Metadata } from "next";
import Link from "next/link";
import { AiSummary } from "@/components/ai-summary";
import { Empty, PageHead } from "@/components/bits";
import { Columns, Rows } from "@/components/charts";
import { requireUser } from "@/lib/auth";
import { addDays, clinicNow, formatDate, isDate } from "@/lib/dates";
import { getDb } from "@/lib/db";
import { getInsights } from "@/lib/insights";

export const metadata: Metadata = { title: "Insights" };
export default async function InsightsPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string; group?: string }> }) {
  await requireUser("admin");
  const p = await searchParams, today = clinicNow().date;
  const to = isDate(String(p.to)) ? p.to! : today;
  let from = isDate(String(p.from)) ? p.from! : addDays(to, -29);
  if (from > to || from < addDays(to, -730)) from = addDays(to, -29);
  let group = (["day", "week", "month"].includes(p.group ?? "") ? p.group : "week") as "day" | "week" | "month";
  if (group === "day" && from < addDays(to, -62)) group = "week"; // Keep the bars wide enough to read.
  const i = await getInsights(await getDb(), { from, to, group });
  const label = (d: string) => (group === "month" ? new Date(`${d}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", year: "2-digit", timeZone: "UTC" }) : formatDate(d, "short").split(", ")[1]);
  const pct = (n: number) => (i.total ? `${Math.round((n / i.total) * 100)}%` : "0%");
  return (
    <>
      <PageHead title="Insights" sub={`Counted from visits dated ${formatDate(from, "short")} to ${formatDate(to, "short")}.`} />
      <form key={from + to + group} className="mb-6 flex flex-wrap items-end gap-3"><label className="font-semibold">From<input className="input mt-1 font-normal" type="date" name="from" defaultValue={from} /></label><label className="font-semibold">To<input className="input mt-1 font-normal" type="date" name="to" defaultValue={to} /></label>
        <label className="font-semibold">Group by<select className="input mt-1 font-normal" name="group" defaultValue={group}><option value="day">Day</option><option value="week">Week</option><option value="month">Month</option></select></label><button className="btn btn-primary">Apply</button><Link className="btn btn-quiet" href={`?from=${addDays(today, -89)}&to=${today}&group=week`}>Last 90 days</Link></form>
      {i.total ? <div className="space-y-5">
        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line lg:grid-cols-4">{[["Appointments", i.total, ""], ["Completed", i.completed, pct(i.completed)], ["Pending or approved", i.pending + i.approved, pct(i.pending + i.approved)], ["Cancelled", i.cancelled, `${pct(i.cancelled)}: ${i.byPatient} by patients, ${i.byClinic} by the clinic`]].map(([k, v, n]) => <div key={k} className="flex flex-col bg-white px-4 py-3"><dt className="text-soft">{k}</dt><dd className="font-display text-3xl font-bold">{v}</dd><dd className="text-[0.9375rem] text-soft">{n}</dd></div>)}</dl>
        <Columns key={from + to + group} title={`Visits by ${group}`} points={i.trend.map((t) => ({ ...t, label: label(t.label) }))} />
        <div className="grid gap-5 lg:grid-cols-3"><Rows title="Popular services" points={i.services} /><Columns title="Start hour" points={i.hours} /><Columns title="Day of the week" points={i.weekdays} /></div>
        <AiSummary key={`ai${from}${to}${group}`} range={{ from, to, group }} />
      </div> : <Empty title="No appointments in this range">Choose other dates.</Empty>}
    </>
  );
}
