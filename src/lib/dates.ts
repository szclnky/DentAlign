/** All appointment times are clinic-local. The Philippines has a single time zone and no daylight saving. */
export const CLINIC_TZ = "Asia/Manila";
export const MAX_DAYS_AHEAD = 90;

export function clinicNow(now = new Date()) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: CLINIC_TZ, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
    }).formatToParts(now).map((x) => [x.type, x.value]),
  );
  return { date: `${p.year}-${p.month}-${p.day}`, minutes: +p.hour * 60 + +p.minute };
}

export const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && addDays(s, 0) === s;
export function addDays(date: string, days: number) {
  const d = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return "";
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
export const weekday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();
export const toMin = (t: string) => +t.slice(0, 2) * 60 + +t.slice(3, 5);
export const toTime = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

export function formatDate(date: string, style: "long" | "short" = "long") {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC", weekday: style === "long" ? "long" : "short", month: style === "long" ? "long" : "short", day: "numeric",
    year: style === "long" ? "numeric" : undefined,
  }).format(new Date(`${date}T00:00:00Z`));
}
export function formatTime(t: string) {
  const m = toMin(t), h = Math.floor(m / 60);
  return `${h % 12 || 12}:${String(m % 60).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}
export const formatStamp = (d: Date | string) =>
  new Intl.DateTimeFormat("en-US", { timeZone: CLINIC_TZ, month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(d));
