import type { Metadata } from "next";
import Link from "next/link";
import { readNotifications } from "@/app/actions";
import { Empty, PageHead } from "@/components/bits";
import { ActionButton } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { formatStamp } from "@/lib/dates";
import { getDb } from "@/lib/db";

export const metadata: Metadata = { title: "Notifications" };
export default async function Notifications() {
  const user = await requireUser("patient");
  const list = await (await getDb()).query<{ id: string; title: string; body: string; link: string; read: boolean; at: Date }>(
    `select id, title, body, link, read_at is not null as read, created_at as at from notifications where user_id = $1 order by created_at desc limit 50`, [user.id]);
  return (
    <div className="mx-auto max-w-2xl"><PageHead title="Notifications">{list.some((n) => !n.read) && <ActionButton action={readNotifications} className="btn-quiet btn-small">Mark all as read</ActionButton>}</PageHead>
      {list.length ? <ul className="grid gap-2">{list.map((n) => (
        <li key={n.id}><Link href={n.link || "/dashboard"} className={`panel block hover:border-petrol ${n.read ? "" : "border-l-4 border-l-aqua"}`}><span className="flex flex-wrap justify-between gap-x-4"><strong>{n.title}{!n.read && <span className="sr-only"> (unread)</span>}</strong><span className="text-[0.9375rem] text-soft">{formatStamp(n.at)}</span></span><span className="text-soft">{n.body}</span></Link></li>
      ))}</ul> : <Empty title="No notifications yet">Updates about your visits will appear here.</Empty>}
    </div>
  );
}
