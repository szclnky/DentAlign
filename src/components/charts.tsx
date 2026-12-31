"use client";
import { useState } from "react";
import type { Point } from "@/lib/insights";

/** One-colour columns from zero. Values show on hover, tap and focus, and in the table. */
export function Columns({ title, points, unit = "appointments" }: { title: string; points: Point[]; unit?: string }) {
  const [on, setOn] = useState<number | null>(null);
  const max = Math.max(1, ...points.map((p) => p.value));
  const step = Math.ceil(points.length / 6);
  return (
    <figure className="panel min-w-0">
      <figcaption className="flex min-h-12 flex-wrap items-baseline justify-between gap-x-4"><h2>{title}</h2><p aria-live="polite" className="text-soft">{on === null ? `Highest: ${max}` : <><strong className="text-ink">{points[on].value}</strong> {unit}, {points[on].label}</>}</p></figcaption>
      <div className="mt-2 flex h-44 items-end gap-0.5 border-b border-[#9fb9c0]" onMouseLeave={() => setOn(null)}>
        {points.map((p, i) => (
          <button key={p.label} type="button" aria-label={`${p.label}: ${p.value} ${unit}`} onMouseEnter={() => setOn(i)} onFocus={() => setOn(i)} onBlur={() => setOn(null)} onClick={() => setOn(i)} className="group flex h-full min-w-0 flex-1 items-end justify-center">
            <span className={`w-full max-w-9 rounded-t transition-colors ${on === i ? "bg-petrol-deep" : "bg-petrol"}`} style={{ height: `${(p.value / max) * 100}%` }} />
          </button>
        ))}
      </div>
      <div className="mt-1 flex gap-0.5 text-sm text-soft" aria-hidden>{points.map((p, i) => <span key={p.label} className="min-w-0 flex-1 overflow-visible whitespace-nowrap text-center">{i % step === 0 ? p.label : ""}</span>)}</div>
      <DataTable points={points} unit={unit} />
    </figure>
  );
}
export function Rows({ title, points, unit = "appointments" }: { title: string; points: Point[]; unit?: string }) {
  const max = Math.max(1, ...points.map((p) => p.value));
  return (
    <figure className="panel min-w-0"><figcaption><h2 className="mb-4">{title}</h2></figcaption>
      {points.length ? <ul className="space-y-3">{points.map((p) => (
        <li key={p.label} title={`${p.label}: ${p.value} ${unit}`}><div className="flex justify-between gap-3"><span>{p.label}</span><strong>{p.value}</strong></div><div className="mt-1 h-3"><div className="h-full rounded-r bg-petrol" style={{ width: `${(p.value / max) * 100}%` }} /></div></li>
      ))}</ul> : <p className="text-soft">No appointments in this range.</p>}
    </figure>
  );
}
const DataTable = ({ points, unit }: { points: Point[]; unit: string }) => (
  <details className="mt-3"><summary className="link w-fit">View as table</summary>
    <div className="mt-2 max-h-56 overflow-auto"><table className="w-full text-left"><thead><tr><th className="py-1 font-semibold">Period</th><th className="py-1 text-right font-semibold capitalize">{unit}</th></tr></thead><tbody>{points.map((p) => <tr key={p.label} className="border-t border-line"><td className="py-1">{p.label}</td><td className="py-1 text-right tabular-nums">{p.value}</td></tr>)}</tbody></table></div>
  </details>
);
