import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createAppointment } from "../src/lib/appointments";
import { answer, redact } from "../src/lib/ai/assistant";
import { chunk, deleteDocument, listDocuments, saveDocument } from "../src/lib/ai/knowledge";
import { findDates, findTimes, parseWish } from "../src/lib/ai/parse";
import { addDays, clinicNow } from "../src/lib/dates";
import { getInsights } from "../src/lib/insights";
import { testDb } from "./helpers";

let t: Awaited<ReturnType<typeof testDb>>, ana: string, admin: string;
const ask = (message: string, userId: string | null = null) => answer(t.db, { userId, message, history: [] });
const realFetch = globalThis.fetch;
before(async () => { t = await testDb(); ana = await t.user("Ana"); admin = await t.user("Admin", "admin"); });
after(() => { globalThis.fetch = realFetch; });

/** Stands in for Gemini, records what was sent and replies as told. */
async function withGemini<T>(reply: object | number, fn: (sent: string[]) => Promise<T>) {
  const sent: string[] = [];
  process.env.AI_PROVIDER = "gemini"; process.env.GEMINI_API_KEY = "test-key";
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    sent.push(String(init.body));
    if (typeof reply === "number") return new Response("{}", { status: reply });
    if (String(url).includes("batchEmbed")) return Response.json({ embeddings: JSON.parse(String(init.body)).requests.map(() => ({ values: Array(768).fill(0.1) })) });
    return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(reply) }] } }] });
  }) as typeof fetch;
  try { return await fn(sent); } finally { process.env.AI_PROVIDER = "mock"; delete process.env.GEMINI_API_KEY; globalThis.fetch = realFetch; }
}

test("dates and times in plain language", () => {
  const thu = "2026-12-31"; // a Thursday
  assert.deepEqual(findDates("friday", thu), { from: "2027-01-01", to: "2027-01-01" });
  assert.deepEqual(findDates("next Friday afternoon", thu), { from: "2027-01-08", to: "2027-01-08" });
  assert.deepEqual(findDates("next week", thu), { from: "2027-01-04", to: "2027-01-10" });
  assert.equal(findDates("January 5", thu)?.from, "2027-01-05");
  assert.equal(findDates("on the 5th of Jan", thu)?.from, "2027-01-05");
  assert.equal(findDates("tomorrow", thu)?.from, "2027-01-01");
  assert.deepEqual(findTimes("after 2pm"), { timeFrom: "14:00" });
  assert.deepEqual(findTimes("at 10:30 am"), { timeFrom: "10:30", timeTo: "11:30" });
});

test("booking requests are told apart from questions", () => {
  const s = [{ id: "c", name: "Cleaning (Tooth scaling)" }, { id: "k", name: "Check-up" }], d = [{ id: "r", name: "Dr. John Reyes" }];
  assert.deepEqual(parseWish("I want a cleaning appointment next Friday afternoon with Dr Reyes", s, d, "2026-12-31"),
    { serviceId: "c", dentistId: "r", from: "2027-01-08", to: "2027-01-08", timeFrom: "12:00" });
  for (const q of ["How do I book an appointment?", "What is a cleaning?", "Cancel my check-up tomorrow"]) assert.equal(parseWish(q, s, d, "2026-12-31"), null);
});

test("long documents split without losing words", () => {
  const text = Array.from({ length: 400 }, (_, i) => `word${i}`).join(" ");
  const c = chunk(text);
  assert.ok(c.length > 1 && c.every((x) => x.length <= 700));
  assert.equal(c.join(" ").replace(/\s+/g, " "), text);
});

test("answers come from the right document and name it", async () => {
  assert.deepEqual((await ask("What does pending mean?")).sources, ["What the appointment statuses mean"]);
  assert.deepEqual((await ask("What are your opening hours?")).sources, ["Opening hours"]);
  assert.deepEqual((await ask("What services do you offer?")).sources, ["Services"]);
  assert.deepEqual((await ask("How do I reschedule an appointment?")).sources, ["Cancellation and rescheduling policy"]);
});

test("unknown questions get an honest answer", async () => {
  for (const q of ["Do you accept insurance?", "How much does a cleaning cost?", "Where can I park?"]) {
    const r = await ask(q);
    assert.match(r.content, /doesn't cover that/, q);
    assert.deepEqual(r.sources, []);
  }
});

test("knowledge edits change answers right away", async () => {
  await saveDocument(t.db, admin, { title: "Parking", category: "FAQ", content: "Patients can park behind the building for free." });
  assert.deepEqual((await ask("Where can I park?")).sources, ["Parking"]);
  const doc = (await listDocuments(t.db)).find((d) => d.title === "Parking")!;
  assert.equal(doc.indexed, doc.chunks);
  await deleteDocument(t.db, admin, doc.id);
  assert.match((await ask("Where can I park?")).content, /doesn't cover/);
});

test("urgent and medical questions never reach a model", () =>
  withGemini({ answer: "x" }, async (sent) => {
    for (const q of ["My face is swollen and I can't breathe", "bleeding won't stop", "The bleeding won\u2019t stop", "my jaw is very swollen", "I have severe tooth pain"]) assert.match((await ask(q)).content, /911/, q);
    assert.match((await ask("What antibiotic should I take?")).content, /can't diagnose/);
    assert.equal(sent.length, 0);
  }));

test("booking requests offer real times and book nothing", async () => {
  const before = await t.db.query("select 1 from appointments");
  const r = await ask("I want a cleaning next Friday afternoon");
  assert.ok(r.slots.length > 0 && r.slots.every((s) => s.time >= "12:00" && s.service.startsWith("Cleaning")));
  assert.equal((await t.db.query("select 1 from appointments")).length, before.length);
  assert.match((await ask("Book me something tomorrow")).content, /Which service/);
});

test("people only see their own appointments, without a model", async () => {
  await createAppointment(t.db, ana, { serviceId: await t.service("Check"), dentistId: await t.dentist("Santos"), date: addDays(clinicNow().date, 5), time: "10:00" });
  await withGemini({ answer: "x" }, async (sent) => {
    assert.match((await ask("When is my appointment?", ana)).content, /Check-up with Dr. Maria Santos/);
    assert.match((await ask("When is my appointment?")).content, /Sign in/);
    assert.match((await ask("Show my bookings", admin)).content, /no upcoming/);
    assert.equal(sent.length, 0);
  });
});

test("AI replies: sources are checked, contact details removed", () =>
  withGemini({ answer: "We open at 9.", found: true, sources: [1, 99], booking: null }, async (sent) => {
    const r = await ask("Are you open? Email me at ana@mail.com or +63 917 123 4567");
    assert.equal(r.content, "We open at 9.");
    assert.equal(r.sources.length, 1);
    assert.equal(r.notice, undefined);
    assert.ok(sent.length >= 2 && sent.every((b) => !b.includes("ana@mail.com") && !b.includes("917 123")));
  }));

test("AI bookings are checked against the real schedule", () => {
  const date = addDays(clinicNow().date, 5);
  return withGemini({ answer: "Booked for 10:00!", found: true, sources: [], booking: { service: "Check-up", dentist: "Dr. Maria Santos", date_from: date, date_to: date, time_from: "10:00", time_to: "10:30" } }, async () => {
    const r = await ask("check-up please");
    assert.ok(!r.content.includes("Booked for") && /Nothing is booked/.test(r.content));
    assert.ok(r.slots.every((s) => !(s.date === date && s.time === "10:00"))); // Ana holds that time
  });
});

test("an invented service or a broken reply is handled", async () => {
  await withGemini({ answer: "", booking: { service: "Brain surgery" } }, async () => assert.match((await ask("book brain surgery")).content, /Which service/));
  await withGemini({ booking: "nonsense" }, async () => assert.match((await ask("What are your opening hours?")).notice!, /unavailable/));
});

test("a used-up free quota still gives a useful, labelled answer", () =>
  withGemini(429, async () => {
    const r = await ask("What are your opening hours?");
    assert.match(r.notice!, /free AI limit/);
    assert.deepEqual(r.sources, ["Opening hours"]);
  }));

test("redaction keeps dates", () => assert.equal(redact("2027-01-05 call 0917-123-4567"), "2027-01-05 call [number]"));

test("insights add up", async () => {
  const today = clinicNow().date;
  for (const group of ["day", "week", "month"] as const) {
    const i = await getInsights(t.db, { from: today, to: addDays(today, 30), group });
    assert.equal(i.total, 1);
    for (const s of [i.trend, i.services, i.hours, i.weekdays]) assert.equal(s.reduce((n, p) => n + p.value, 0), 1);
  }
});

test("busy AI service is retried, quota errors are not", async () => {
  const { generateJson } = await import("../src/lib/ai/provider");
  const realFetch = globalThis.fetch, { AI_PROVIDER, GEMINI_API_KEY } = process.env;
  delete process.env.AI_PROVIDER;
  process.env.GEMINI_API_KEY = "test";
  try {
    let calls = 0;
    globalThis.fetch = (async () => (++calls < 3 ? new Response("", { status: 503 }) : Response.json({ candidates: [{ content: { parts: [{ text: '{"answer":"ok"}' }] } }] }))) as typeof fetch;
    assert.deepEqual(await generateJson("s", [{ role: "user", content: "q" }]), { answer: "ok" });
    assert.equal(calls, 3);
    calls = 0;
    globalThis.fetch = (async () => (calls++, new Response("", { status: 429 }))) as typeof fetch;
    await assert.rejects(generateJson("s", [{ role: "user", content: "q" }]), { kind: "quota" });
    assert.equal(calls, 1);
  } finally {
    globalThis.fetch = realFetch;
    if (AI_PROVIDER === undefined) delete process.env.AI_PROVIDER; else process.env.AI_PROVIDER = AI_PROVIDER;
    if (GEMINI_API_KEY === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = GEMINI_API_KEY;
  }
});
