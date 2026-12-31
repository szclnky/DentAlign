import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { answer, type Turn } from "@/lib/ai/assistant";
import { clientIp, getUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { allow } from "@/lib/rate-limit";

export const maxDuration = 60;
const Body = z.object({ message: z.string().trim().min(1).max(1000), earlier: z.array(z.string().max(1000)).max(3).default([]) });

export async function POST(request: NextRequest) {
  if (!request.headers.get("content-type")?.startsWith("application/json")) return NextResponse.json({ error: "Unsupported request." }, { status: 415 });
  const p = Body.safeParse(await request.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "Write a message of up to 1,000 characters." }, { status: 400 });
  try {
    const db = await getDb();
    const user = await getUser();
    if (!(await allow(db, user ? `chat:${user.id}` : `chat:${await clientIp()}`, user ? 40 : 15, 3600)))
      return NextResponse.json({ error: "You've reached the hourly message limit. Try again later, or use the booking page." }, { status: 429 });
    // Visitors' own earlier questions give context. Assistant turns are never accepted from the browser.
    const history: Turn[] = user
      ? (await db.query<Turn>("select role, content from chat_messages where user_id = $1 order by created_at desc limit 6", [user.id])).reverse()
      : p.data.earlier.map((content) => ({ role: "user" as const, content }));
    const reply = await answer(db, { userId: user?.id ?? null, message: p.data.message, history });
    if (user) {
      const { content, ...meta } = reply;
      await db.query("insert into chat_messages (user_id, role, content) values ($1, 'user', $2)", [user.id, p.data.message]);
      await db.query("insert into chat_messages (user_id, role, content, meta) values ($1, 'assistant', $2, $3::jsonb)", [user.id, content, JSON.stringify(meta)]);
    }
    return NextResponse.json(reply);
  } catch (e) {
    console.error("Chat failed:", e instanceof Error ? e.message : "unknown error");
    return NextResponse.json({ error: "The assistant couldn't answer. Try again." }, { status: 500 });
  }
}
