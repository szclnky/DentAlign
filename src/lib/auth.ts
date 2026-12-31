import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getDb } from "./db";

export type User = { id: string; name: string; email: string; phone: string; role: "patient" | "admin" };
const COOKIE = "dentalign_session";
const DAYS = 7;
const hash = (t: string) => createHash("sha256").update(t).digest("hex");

export async function startSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  const db = await getDb();
  await db.query("delete from sessions where expires_at < now()");
  await db.query("insert into sessions (token_hash, user_id, expires_at) values ($1, $2, now() + make_interval(days => $3))", [hash(token), userId, DAYS]);
  (await cookies()).set(COOKIE, token, {
    httpOnly: true, sameSite: "lax", path: "/", maxAge: DAYS * 86400,
    secure: process.env.NODE_ENV === "production" && process.env.DENTALIGN_LOCAL_DB !== "1",
  });
}

export async function endSession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await (await getDb()).query("delete from sessions where token_hash = $1", [hash(token)]);
  jar.delete(COOKIE);
}

/** The signed-in user, checked against the database once per request. */
export const getUser = cache(async (): Promise<User | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const [u] = await (await getDb()).query<User>(
    "select u.id, u.name, u.email, u.phone, u.role from sessions s join users u on u.id = s.user_id where s.token_hash = $1 and s.expires_at > now()", [hash(token)]);
  return u ?? null;
});

export async function requireUser(role?: User["role"]): Promise<User> {
  const user = await getUser();
  if (!user) redirect("/login");
  if (role && user.role !== role) redirect(user.role === "admin" ? "/admin" : "/dashboard");
  return user;
}

export async function clientIp() {
  const h = await headers();
  return h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
}
