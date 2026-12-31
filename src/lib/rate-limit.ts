import type { Queryable } from "./db";

/** Counts one use. Returns false once the limit for the window is reached. Shared by all server instances. */
export async function allow(q: Queryable, key: string, limit: number, windowSeconds: number) {
  const [r] = await q.query<{ count: number }>(
    `insert into rate_limits (key, count, resets_at) values ($1, 1, now() + make_interval(secs => $2))
     on conflict (key) do update set
       count = case when rate_limits.resets_at < now() then 1 else rate_limits.count + 1 end,
       resets_at = case when rate_limits.resets_at < now() then excluded.resets_at else rate_limits.resets_at end
     returning count`, [key, windowSeconds]);
  if (r.count === 1) await q.query("delete from rate_limits where resets_at < now() - interval '1 day'");
  return r.count <= limit;
}
