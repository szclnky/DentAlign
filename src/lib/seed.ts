import type { Db } from "./db";
import { saveDocument } from "./ai/knowledge";
import { hashPassword } from "./password";

const SERVICES: [string, number, string][] = [
  ["Cleaning (Tooth scaling)", 30, "Removes plaque and tartar from the teeth and along the gum line."],
  ["Filling", 45, "Repairs a tooth damaged by decay with a filling material."],
  ["Extraction", 30, "Removes a tooth that can't be saved or is causing problems."],
  ["Check-up", 15, "A general examination of the teeth and gums."],
];
const DENTISTS = ["Dr. Maria Santos", "Dr. John Reyes"];

// Sample content that matches how this site works. The clinic should review and replace it.
const DOCS: [string, string, string][] = [
  ["How to book an appointment", "FAQ", `To book an appointment, sign in and open Book. Choose a service, then a dentist, a date and an open time. Review the details and send the request.\n\nBookings start as a request. The clinic reviews each request and approves or declines it. You get a notification on the site when the status changes. You can book up to 90 days ahead and hold up to 5 upcoming appointments at once.`],
  ["What the appointment statuses mean", "FAQ", `Pending means the clinic has received the request but has not approved it yet. The time is held for you while it is pending.\n\nApproved means the visit is confirmed. Cancelled means the request was declined, or the visit was called off by you or the clinic. Completed means the visit has taken place.`],
  ["Cancellation and rescheduling policy", "Policies", `You can cancel or reschedule a pending request at any time before the visit. You can cancel or reschedule an approved appointment online up to 24 hours before it starts.\n\nTo cancel or reschedule, open the appointment from your dashboard and choose Reschedule or Cancel. A rescheduled appointment goes back to Pending so the clinic can review the new time. The original time is released right away.`],
  ["Preparing for your visit", "Education", `To prepare for a visit, brush your teeth beforehand and bring a list of any medicines you take and any allergies. Tell the dentist about medical conditions, pregnancy or past problems with dental treatment.\n\nIf you feel nervous about treatment, say so. The dentist can explain each step before starting.`],
  ["Everyday tooth care", "Education", `Brush your teeth twice a day with a fluoride toothpaste for about two minutes. Clean between your teeth once a day with floss or an interdental brush. Limit sugary snacks and drinks.\n\nThis is general advice. Your dentist can tell you what suits your teeth and gums.`],
];

export async function seed(db: Db, o: { demoUsers: boolean }) {
  const [{ n }] = await db.query<{ n: number }>("select count(*)::int as n from services");
  if (n === 0) {
    await db.tx(async (q) => {
      for (const [name, min, desc] of SERVICES) await q.query("insert into services (name, duration_min, description) values ($1, $2, $3)", [name, min, desc]);
      for (const name of DENTISTS) await q.query("insert into dentists (name, bio) values ($1, 'General dentist.')", [name]);
      await q.query("insert into dentist_services select d.id, s.id from dentists d, services s");
      // Every day, 9 AM to 5 PM, matching the demo. The clinic can change this under Dentists.
      await q.query("insert into dentist_hours select d.id, w, 540, 1020 from dentists d, generate_series(0, 6) w");
    });
    for (const [title, category, content] of DOCS) await saveDocument(db, null, { title, category, content });
  }
  if (o.demoUsers) await seedDemo(db);
}

/** Made-up accounts and visits for development. Never runs against a real database. */
async function seedDemo(db: Db) {
  const [{ n }] = await db.query<{ n: number }>("select count(*)::int as n from users");
  if (n) return;
  const [admin, patient] = await Promise.all([hashPassword("dentalign-admin"), hashPassword("dentalign-patient")]);
  await db.query("insert into users (name, email, password_hash, role) values ('Clinic Admin', 'admin@dentalign.test', $1, 'admin')", [admin]);
  for (const name of ["Ana Sample", "Ben Sample", "Carla Sample", "Dino Sample"])
    await db.query("insert into users (name, email, phone, password_hash) values ($1, $2, '+63 900 000 0000', $3)", [name, `${name.split(" ")[0].toLowerCase()}@dentalign.test`, patient]);
  await db.query(
    `insert into appointments (user_id, service_id, dentist_id, starts_at, ends_at, status, cancelled_by, created_at)
     select u.id, s.id, d.id, t.at, t.at + make_interval(mins => s.duration_min),
       case when t.i % 7 = 0 then 'cancelled' when t.at > now() then case when t.i % 3 = 0 then 'pending' else 'approved' end else 'completed' end,
       case when t.i % 7 = 0 then case when t.i % 2 = 0 then 'admin' else 'patient' end end, t.at - interval '6 days'
     from (select i, ((now() at time zone 'Asia/Manila')::date - 60 + i + make_interval(hours => 9 + (i * i) % 7)) at time zone 'Asia/Manila' as at from generate_series(0, 72) i where i % 7 <> 3) t
     join (select id, row_number() over (order by email) - 1 as r from users where role = 'patient') u on u.r = t.i % 4
     join (select id, duration_min, row_number() over (order by name) - 1 as r from services) s on s.r = (t.i * t.i + t.i / 5) % 4
     join (select id, row_number() over (order by name) - 1 as r from dentists) d on d.r = t.i % 2`);
}
