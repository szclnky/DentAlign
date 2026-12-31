import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Db, Queryable } from "./db";

/** Splits a migration into statements, keeping $$ ... $$ blocks whole. */
export function splitSql(sql: string) {
  const out: string[] = [];
  let buf = "";
  let inBody = false;
  for (const line of sql.split(/\r?\n/)) {
    if (!inBody && line.trim().startsWith("--")) continue;
    if ((line.match(/\$\$/g) ?? []).length % 2) inBody = !inBody;
    buf += line + "\n";
    if (!inBody && line.trimEnd().endsWith(";")) {
      out.push(buf);
      buf = "";
    }
  }
  if (buf.trim()) out.push(buf);
  return out;
}

export async function migrate(db: Db) {
  await db.query("create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())");
  await db.query("alter table schema_migrations enable row level security");
  const dir = join(process.cwd(), "db", "migrations");
  const done = new Set((await db.query<{ name: string }>("select name from schema_migrations")).map((r) => r.name));
  const applied: string[] = [];
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
    if (done.has(file)) continue;
    await db.tx(async (q: Queryable) => {
      for (const s of splitSql(readFileSync(join(dir, file), "utf8"))) await q.query(s);
      await q.query("insert into schema_migrations (name) values ($1)", [file]);
    });
    applied.push(file);
  }
  return applied;
}
