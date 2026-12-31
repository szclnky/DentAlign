import type { Metadata } from "next";
import { Empty, PageHead } from "@/components/bits";
import { requireUser } from "@/lib/auth";
import { formatStamp } from "@/lib/dates";
import { getDb } from "@/lib/db";

export const metadata: Metadata = { title: "Activity" };
export default async function ActivityPage() {
  await requireUser("admin");
  const rows = await (await getDb()).query<{ id: string; action: string; detail: string; at: Date; who: string }>(
    "select l.id, l.action, l.detail, l.created_at as at, coalesce(u.name, 'Deleted account') as who from audit_log l left join users u on u.id = l.actor_id order by l.created_at desc limit 100");
  return (
    <><PageHead title="Activity" sub="The last 100 changes made by administrators." />
      {rows.length ? <ol className="panel divide-y divide-line">{rows.map((r) => <li key={r.id} className="flex flex-wrap justify-between gap-x-6 py-3 first:pt-0 last:pb-0"><div className="min-w-0"><strong>{r.action}</strong><p className="break-words text-soft">{r.detail}</p></div><p className="text-[0.9375rem] text-soft">{formatStamp(r.at)}, {r.who}</p></li>)}</ol> : <Empty title="No activity yet">Approvals, edits and removals will be listed here.</Empty>}</>
  );
}
