import type { Metadata } from "next";
import { Chat, type Message } from "@/components/chat";
import { PageHead } from "@/components/bits";
import { getUser } from "@/lib/auth";
import { getDb } from "@/lib/db";

export const metadata: Metadata = { title: "Assistant" };
export default async function Assistant() {
  const user = await getUser();
  const rows = user ? (await (await getDb()).query<{ role: "user" | "assistant"; content: string; meta: object }>("select role, content, meta from chat_messages where user_id = $1 order by created_at desc limit 40", [user.id])).reverse() : [];
  return (
    <div className="mx-auto max-w-3xl">
      <PageHead title="Clinic assistant" sub="Automated answers from the clinic's own information, plus real open times. It can't diagnose or prescribe. Don't share private medical details." />
      <Chat signedIn={!!user} initial={rows.map(({ role, content, meta }): Message => ({ role, content, ...meta }))} />
    </div>
  );
}
