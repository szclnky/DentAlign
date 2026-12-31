import { connectPostgres } from "../src/lib/db";
import { migrate } from "../src/lib/migrate";
import { hashPassword } from "../src/lib/password";
import { seed } from "../src/lib/seed";

// npm run db:migrate   creates or updates the tables and adds the starter services, dentists and documents
// npm run db:admin     creates an administrator, or resets their password, from ADMIN_EMAIL and ADMIN_PASSWORD
async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Add DATABASE_URL to .env.local first. (Local development needs no setup: just run npm run dev.)");
  const db = await connectPostgres(url);
  try {
    if (process.argv[2] === "migrate") {
      const applied = await migrate(db);
      await seed(db, { demoUsers: false });
      console.log(applied.length ? `Applied: ${applied.join(", ")}` : "The database is already up to date.");
    } else if (process.argv[2] === "admin") {
      const email = process.env.ADMIN_EMAIL?.trim().toLowerCase(), password = process.env.ADMIN_PASSWORD;
      if (!email || !password || password.length < 12) throw new Error("Set ADMIN_EMAIL and ADMIN_PASSWORD (12 characters or more) in .env.local.");
      const [u] = await db.query<{ id: string }>(
        `insert into users (name, email, password_hash, role) values ($1, $2, $3, 'admin')
         on conflict (email) do update set password_hash = excluded.password_hash, role = 'admin' returning id`,
        [process.env.ADMIN_NAME || "Clinic Admin", email, await hashPassword(password)]);
      await db.query("delete from sessions where user_id = $1", [u.id]);
      console.log("Administrator ready. Remove ADMIN_PASSWORD from .env.local now.");
    } else throw new Error("Use: migrate or admin");
  } finally {
    await db.end();
  }
}
main().catch((e) => { console.error(e.message); process.exitCode = 1; });
