import { CalendarCheck2, CircleCheckBig, CircleX, Hourglass } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import type { Status } from "@/lib/appointments";

const STATUS = {
  pending: ["Pending", Hourglass, "bg-[#fdf0cf] text-[#6b4800]"], approved: ["Approved", CalendarCheck2, "bg-[#d5f1f5] text-petrol-deep"],
  completed: ["Completed", CircleCheckBig, "bg-[#e0e8ea] text-ink"], cancelled: ["Cancelled", CircleX, "bg-gum-soft text-danger"],
} as const;
export function StatusBadge({ status }: { status: Status }) {
  const [label, Icon, tone] = STATUS[status];
  return <span className={`badge ${tone}`}><Icon className="size-4" aria-hidden />{label}</span>;
}

export const PageHead = ({ title, children, sub }: { title: string; children?: ReactNode; sub?: ReactNode }) => (
  <div className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
    <div><h1>{title}</h1>{sub && <p className="mt-1.5 max-w-[65ch] text-soft">{sub}</p>}</div>
    {children && <div className="flex flex-wrap gap-2">{children}</div>}
  </div>
);
export const Empty = ({ title, children }: { title: string; children?: ReactNode }) => (
  <div className="rounded-xl border border-dashed border-[#a9c0c6] px-5 py-8 text-center"><p className="font-semibold">{title}</p>{children && <div className="mt-1 text-soft">{children}</div>}</div>
);
export const Logo = ({ href = "/" }: { href?: string }) => (
  <Link href={href} className="flex items-center gap-2 font-display text-xl font-bold tracking-tight">
    <svg viewBox="0 0 160 160" className="size-8" aria-hidden>
      <path d="M2 60C0 20 20 0 45 3c50 8 92 62 92 104 0 28-10 48-22 46-14-3-10-40-22-62C76 60 40 48 2 60Z" fill="#27c4d6" />
      <path d="M90 10c36-14 66 6 66 42 0 22-6 42-12 56-2-38-22-74-54-98Z" fill="#0a9bd6" /><path d="M6 74c22-14 54 2 72 30-22 2-20 48-32 50C30 150 6 104 6 74Z" fill="#0a5f73" />
    </svg>
    DentAlign
  </Link>
);
export const Loading = () => (
  <div role="status" aria-label="Loading" className="space-y-4"><div className="skeleton h-10 w-64 max-w-full" /><div className="skeleton h-28" /><div className="skeleton h-56" /></div>
);
