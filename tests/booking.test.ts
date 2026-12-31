import assert from "node:assert/strict";
import { before, test } from "node:test";
import { changeStatus, createAppointment, getAppointment, listForPatient, loadAvailability, rescheduleAppointment, searchAppointments, suggestSlots, UserError, type Actor } from "../src/lib/appointments";
import { addTimeOff, listDentists, removeService, saveDentist, saveService } from "../src/lib/clinic";
import { addDays, clinicNow } from "../src/lib/dates";
import { migrate } from "../src/lib/migrate";
import { hashPassword, verifyPassword } from "../src/lib/password";
import { allow } from "../src/lib/rate-limit";
import { buildSlots } from "../src/lib/slots";
import { testDb } from "./helpers";

let t: Awaited<ReturnType<typeof testDb>>;
let ana: Actor, ben: Actor, admin: Actor, filling: string, checkup: string, santos: string, reyes: string;
const day = (n: number) => addDays(clinicNow().date, n);
const fails = (p: Promise<unknown>, re: RegExp) => assert.rejects(p, (e: Error) => e instanceof UserError && re.test(e.message));

before(async () => {
  t = await testDb();
  ana = { id: await t.user("Ana"), role: "patient" };
  ben = { id: await t.user("Ben"), role: "patient" };
  admin = { id: await t.user("Admin", "admin"), role: "admin" };
  [filling, checkup, santos, reyes] = [await t.service("Filling"), await t.service("Check"), await t.dentist("Santos"), await t.dentist("Reyes")];
});

test("slots run from 9:00 to 16:00 every 30 minutes", () => {
  const s = buildSlots({ hours: { start: 540, end: 1020 }, busy: [], duration: 30, nowMin: null });
  assert.equal(s.length, 15);
  assert.deepEqual([s[0].time, s.at(-1)!.time], ["09:00", "16:00"]);
  assert.ok(s.every((x) => x.available));
});

test("slots account for visit length, past times and closing time", () => {
  const s = buildSlots({ hours: { start: 540, end: 990 }, busy: [{ start: 600, end: 645 }], duration: 45, nowMin: 545 });
  const at = (time: string) => s.find((x) => x.time === time)!.reason;
  assert.equal(at("09:00"), "past");
  assert.equal(at("09:30"), "booked"); // would run into the 10:00 visit
  assert.equal(at("10:30"), "booked"); // the 10:00 visit runs until 10:45
  assert.equal(at("11:00"), undefined);
  assert.equal(at("16:00"), "closed"); // would end after 16:30
});

test("a booking starts Pending, holds its time and notifies both sides", async () => {
  const id = await createAppointment(t.db, ana.id, { serviceId: filling, dentistId: santos, date: day(3), time: "10:00" });
  const a = (await getAppointment(t.db, id, ana))!;
  assert.deepEqual([a.status, a.date, a.time, a.duration], ["pending", day(3), "10:00", 45]);
  const [d] = await loadAvailability(t.db, { serviceId: checkup, dentistId: santos, from: day(3), to: day(3) });
  assert.deepEqual(d.slots.filter((s) => s.reason === "booked").map((s) => s.time), ["10:00", "10:30"]);
  await fails(createAppointment(t.db, ben.id, { serviceId: checkup, dentistId: santos, date: day(3), time: "10:30" }), /just taken/);
  await createAppointment(t.db, ben.id, { serviceId: checkup, dentistId: reyes, date: day(3), time: "10:00" }); // another dentist is fine
  const n = await t.db.query("select 1 from notifications where user_id = any($1::uuid[]) and link like '/a%'", [[ana.id, admin.id]]);
  assert.ok(n.length >= 2);
});

test("two people booking the same time at once: exactly one succeeds", async () => {
  const o = { serviceId: checkup, dentistId: santos, date: day(4), time: "09:00" };
  const r = await Promise.allSettled([createAppointment(t.db, ana.id, o), createAppointment(t.db, ben.id, o)]);
  assert.deepEqual(r.map((x) => x.status).sort(), ["fulfilled", "rejected"]);
});

test("the database itself refuses overlapping visits", async () => {
  const add = (h: number) => t.db.query(`insert into appointments (user_id, service_id, dentist_id, starts_at, ends_at) values ($1, $2, $3, now() + make_interval(days => 60, mins => $4), now() + make_interval(days => 60, mins => $4 + 30))`, [ana.id, checkup, santos, h]);
  await add(0);
  await assert.rejects(add(15), (e: { code?: string }) => e.code === "23P01");
  await add(30); // back to back is allowed
  await t.db.query("delete from appointments where starts_at > now() + interval '59 days'");
});

test("bad dates, times and ids are refused", async () => {
  const o = { serviceId: checkup, dentistId: santos, date: day(5), time: "11:00" };
  await fails(createAppointment(t.db, ana.id, { ...o, date: day(-1) }), /can't be booked/);
  await fails(createAppointment(t.db, ana.id, { ...o, date: day(200) }), /can't be booked/);
  await fails(createAppointment(t.db, ana.id, { ...o, date: "2027-02-31" }), /valid date/);
  await fails(createAppointment(t.db, ana.id, { ...o, time: "11:10" }), /listed times/);
  await fails(createAppointment(t.db, ana.id, { ...o, time: "17:00" }), /listed times/);
});

test("patients can't see or change each other's appointments, or approve their own", async () => {
  const id = await createAppointment(t.db, ana.id, { serviceId: checkup, dentistId: santos, date: day(6), time: "13:00" });
  assert.equal(await getAppointment(t.db, id, ben), null);
  await fails(changeStatus(t.db, ben, id, "cancelled"), /not found/);
  await fails(rescheduleAppointment(t.db, ben, id, { dentistId: santos, date: day(7), time: "13:00" }), /not found/);
  await fails(changeStatus(t.db, ana, id, "approved"), /Only the clinic/);
  assert.ok((await listForPatient(t.db, ben.id)).every((a) => a.userId === ben.id));
});

test("status rules: approve, complete, cancel, and cancelled times open up again", async () => {
  const o = { serviceId: checkup, dentistId: santos, date: day(8), time: "14:00" };
  const id = await createAppointment(t.db, ben.id, o);
  await fails(changeStatus(t.db, admin, id, "completed"), /Only approved/);
  await changeStatus(t.db, admin, id, "approved");
  await fails(changeStatus(t.db, admin, id, "approved"), /already approved/);
  await fails(changeStatus(t.db, admin, id, "completed"), /once the visit has started/);
  await changeStatus(t.db, ben, id, "cancelled", "Travelling");
  assert.equal((await getAppointment(t.db, id, ben))!.cancelReason, "Travelling");
  await fails(changeStatus(t.db, admin, id, "cancelled"), /already cancelled/);
  const again = await createAppointment(t.db, ben.id, o);
  await t.db.query("update appointments set status = 'approved', starts_at = now() - interval '1 hour', ends_at = now() - interval '45 minutes' where id = $1", [again]);
  await changeStatus(t.db, admin, again, "completed");
  assert.equal((await getAppointment(t.db, again, ben))!.status, "completed");
});

test("approved visits can't be cancelled online within 24 hours", async () => {
  const id = await createAppointment(t.db, ben.id, { serviceId: checkup, dentistId: reyes, date: day(9), time: "09:00" });
  await t.db.query("update appointments set status = 'approved', starts_at = now() + interval '3 hours', ends_at = now() + interval '4 hours' where id = $1", [id]);
  await fails(changeStatus(t.db, ben, id, "cancelled"), /up to 24 hours/);
  await changeStatus(t.db, admin, id, "cancelled");
});

test("rescheduling returns to Pending and frees the old time", async () => {
  const id = await createAppointment(t.db, ben.id, { serviceId: checkup, dentistId: santos, date: day(10), time: "09:00" });
  await changeStatus(t.db, admin, id, "approved");
  await rescheduleAppointment(t.db, ben, id, { dentistId: reyes, date: day(11), time: "15:00" });
  const a = (await getAppointment(t.db, id, ben))!;
  assert.deepEqual([a.status, a.date, a.time, a.dentistId], ["pending", day(11), "15:00", reyes]);
  const [d] = await loadAvailability(t.db, { serviceId: checkup, dentistId: santos, from: day(10), to: day(10) });
  assert.ok(d.slots[0].available);
});

test("time off closes a day and blocks approval of a request already on it", async () => {
  const cara = await t.user("Cara");
  const id = await createAppointment(t.db, cara, { serviceId: checkup, dentistId: reyes, date: day(20), time: "09:00" });
  assert.equal(await addTimeOff(t.db, admin.id, { dentistId: reyes, from: day(20), to: day(21), reason: "Leave" }), 1);
  await fails(changeStatus(t.db, admin, id, "approved"), /isn't available/);
  await fails(createAppointment(t.db, cara, { serviceId: checkup, dentistId: reyes, date: day(21), time: "09:00" }), /isn't available/);
});

test("a patient can hold at most five upcoming appointments", async () => {
  const dan = await t.user("Dan");
  for (let i = 0; i < 5; i++) await createAppointment(t.db, dan, { serviceId: checkup, dentistId: santos, date: day(30 + i), time: "09:00" });
  await fails(createAppointment(t.db, dan, { serviceId: checkup, dentistId: santos, date: day(40), time: "09:00" }), /already have 5/);
});

test("suggestions are real openings and fall forward when the day is full", async () => {
  await addTimeOff(t.db, admin.id, { dentistId: santos, from: day(50), to: day(50), reason: "" });
  await addTimeOff(t.db, admin.id, { dentistId: reyes, from: day(50), to: day(50), reason: "" });
  const r = await suggestSlots(t.db, { serviceId: checkup, from: day(50), to: day(50), timeFrom: "12:00" });
  assert.equal(r.exact, false);
  assert.ok(r.options.length > 0 && r.options.every((s) => s.date > day(50) && s.time >= "12:00"));
});

test("services and dentists: edits, uniqueness and safe removal", async () => {
  await saveService(t.db, admin.id, { name: "Whitening", description: "", duration: 60 });
  await fails(saveService(t.db, admin.id, { name: "whitening", description: "", duration: 30 }), /already exists/);
  await fails(removeService(t.db, admin.id, checkup), /upcoming/);
  await removeService(t.db, admin.id, await t.service("Whitening"));
  const d = (await listDentists(t.db)).find((x) => x.id === santos)!;
  await saveDentist(t.db, admin.id, { ...d, serviceIds: [filling] });
  assert.deepEqual(await loadAvailability(t.db, { serviceId: checkup, dentistId: santos, from: day(1), to: day(1) }), []);
});

test("search filters and treats wildcards as plain text", async () => {
  assert.ok((await searchAppointments(t.db, { search: "dan" })).total >= 5);
  assert.equal((await searchAppointments(t.db, { search: "%" })).total, 0);
  assert.ok((await searchAppointments(t.db, { status: "cancelled" })).rows.every((a) => a.status === "cancelled"));
  await searchAppointments(t.db, { search: "'; drop table users; --" });
});

test("passwords are salted and verified; rate limits hold; migrations run once", async () => {
  const h = await hashPassword("correct horse");
  assert.notEqual(h, await hashPassword("correct horse"));
  assert.equal(await verifyPassword("correct horse", h), true);
  assert.equal(await verifyPassword("wrong", h), false);
  assert.deepEqual([await allow(t.db, "k", 2, 60), await allow(t.db, "k", 2, 60), await allow(t.db, "k", 2, 60)], [true, true, false]);
  assert.deepEqual(await migrate(t.db), []);
});

test("row-level security: an outside database role sees nothing", async () => {
  const open = await t.db.query("select tablename from pg_tables where schemaname = 'public' and not rowsecurity");
  assert.deepEqual(open, []);
  await t.db.exec("create role anon; grant usage on schema public to anon; grant select, insert on all tables in schema public to anon; set role anon");
  try {
    assert.deepEqual(await t.db.query("select * from users"), []);
    assert.deepEqual(await t.db.query("select * from appointments"), []);
    await assert.rejects(t.db.query("insert into users (name, email, password_hash, role) values ('Evil', 'e@e.test', 'x', 'admin')"), /row-level security/);
  } finally {
    await t.db.exec("reset role");
  }
});
