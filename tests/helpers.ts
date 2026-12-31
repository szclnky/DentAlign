import { connectLocal } from "../src/lib/db";
import { migrate } from "../src/lib/migrate";
import { seed } from "../src/lib/seed";

process.env.AI_PROVIDER = "mock";
export async function testDb() {
  const db = await connectLocal();
  await migrate(db);
  await seed(db, { demoUsers: false });
  const user = async (name: string, role = "patient") =>
    (await db.query<{ id: string }>("insert into users (name, email, password_hash, role) values ($1, $2, 'x', $3) returning id", [name, `${name.toLowerCase().replace(/\W/g, "")}@t.test`, role]))[0].id;
  const service = async (like: string) => (await db.query<{ id: string }>("select id from services where name ilike $1", [`${like}%`]))[0].id;
  const dentist = async (like: string) => (await db.query<{ id: string }>("select id from dentists where name ilike $1", [`%${like}%`]))[0].id;
  return { db, user, service, dentist };
}
