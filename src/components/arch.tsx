"use client";
import { useId, type ReactNode } from "react";
import { formatTime } from "@/lib/dates";
import type { Slot } from "@/lib/slots";

// Fifteen points spaced evenly along a half ellipse, left to right.
const CX = 170, CY = 300, RX = 140, RY = 264;
const POINTS = (() => {
  const steps = 600, pts: { x: number; y: number; d: number; turn: number }[] = [];
  let d = 0;
  for (let i = 0; i <= steps; i++) {
    const a = Math.PI - (Math.PI * i) / steps, x = CX + RX * Math.cos(a), y = CY - RY * Math.sin(a);
    if (i) d += Math.hypot(x - pts[i - 1].x, y - pts[i - 1].y);
    pts.push({ x, y, d, turn: (Math.atan2(Math.cos(a) / RX, Math.sin(a) / RY) * 180) / Math.PI });
  }
  return Array.from({ length: 15 }, (_, i) => {
    const p = pts.find((q) => q.d >= (d * i) / 14 - 0.001)!;
    // Rounded so the server and browser render identical markup.
    return { left: `${((p.x / 340) * 100).toFixed(2)}%`, top: `${((p.y / 336) * 100).toFixed(2)}%`, turn: `${p.turn.toFixed(1)}deg` };
  });
})();
const WHY = { past: "already passed", booked: "booked", closed: "not available" };

/** Native radio buttons, so arrow keys and screen readers work as usual. */
export function Arch({ slots, value, onChange, children, intro }: { slots: Slot[]; value: string; onChange: (time: string) => void; children: ReactNode; intro?: boolean }) {
  const name = useId();
  return (
    <fieldset className={`arch ${intro ? "arch-intro" : ""}`}>
      <legend className="sr-only">Start time</legend>
      <svg viewBox="0 0 340 336" className="absolute inset-0 size-full" aria-hidden>
        <path d={`M${CX - RX} ${CY + 4}A${RX} ${RY} 0 0 1 ${CX + RX} ${CY + 4}`} fill="none" stroke="var(--color-gum)" strokeWidth="58" strokeLinecap="round" />
      </svg>
      {slots.map((s, i) => (
        <label key={s.time} className="tooth" title={s.available ? undefined : WHY[s.reason!]} style={{ left: POINTS[i].left, top: POINTS[i].top, "--turn": POINTS[i].turn, "--n": i } as React.CSSProperties}>
          <input type="radio" name={name} value={s.time} checked={value === s.time} disabled={!s.available} onChange={() => onChange(s.time)} aria-label={`${formatTime(s.time)}${s.available ? "" : `, ${WHY[s.reason!]}`}`} />
          <i aria-hidden /><span aria-hidden>{formatTime(s.time).slice(0, -3)}</span>
        </label>
      ))}
      <div className="absolute inset-x-[25%] bottom-[4%] top-[34%] grid place-items-center text-center">{children}</div>
    </fieldset>
  );
}
