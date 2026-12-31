import { addDays, isDate, weekday } from "../dates";

export type Wish = { serviceId?: string; dentistId?: string; from?: string; to?: string; timeFrom?: string; timeTo?: string };
type Named = { id: string; name: string };
const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const SYNONYMS: [RegExp, RegExp][] = [
  [/\b(clean|scal|tartar|plaque)/, /clean|scal/], [/\b(fill|cavit|pasta)/, /fill/],
  [/\b(extract|pull|remov\w* (a |my )?(wisdom )?tooth|bunot)/, /extract/], [/\b(check[- ]?up|consult|exam)/, /check|consult|exam/],
];
const two = (n: number) => String(n).padStart(2, "0");

export function findService(text: string, services: Named[]) {
  const t = text.toLowerCase();
  for (const [said, name] of SYNONYMS) if (said.test(t)) { const s = services.find((x) => name.test(x.name.toLowerCase())); if (s) return s.id; }
  return services.find((s) => (s.name.toLowerCase().match(/[a-z]{4,}/g) ?? []).some((w) => t.includes(w.slice(0, Math.max(5, w.length - 3)))))?.id;
}

export function findDates(text: string, today: string): { from: string; to: string } | null {
  const t = text.toLowerCase();
  const one = (d: string) => ({ from: d, to: d });
  const iso = t.match(/\b\d{4}-\d{2}-\d{2}\b/);
  if (iso && isDate(iso[0])) return one(iso[0]);
  const md = t.match(new RegExp(`\\b(${MONTHS.join("|")})[a-z]*\\.? (\\d{1,2})\\b`)) ?? null;
  const dm = md ? null : t.match(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)? (?:of )?(${MONTHS.join("|")})[a-z]*\\b`));
  if (md || dm) {
    const month = MONTHS.indexOf(md ? md[1] : dm![2]) + 1, day = +(md ? md[2] : dm![1]);
    let d = `${today.slice(0, 4)}-${two(month)}-${two(day)}`;
    if (d < today) d = `${+today.slice(0, 4) + 1}${d.slice(4)}`;
    if (isDate(d)) return one(d);
  }
  if (/\btomorrow\b/.test(t)) return one(addDays(today, 1));
  if (/\btoday\b/.test(t)) return one(today);
  const nextMonday = addDays(today, ((8 - weekday(today)) % 7) || 7);
  const day = DAYS.findIndex((d) => new RegExp(`\\b${d}\\b`).test(t));
  if (day >= 0) {
    // "Next Friday" is the Friday of next week. Plain "Friday" is the coming one. The reply always shows the exact date.
    if (new RegExp(`\\bnext ${DAYS[day]}\\b`).test(t)) return one(addDays(nextMonday, (day + 6) % 7));
    return one(addDays(today, ((day - weekday(today) + 7) % 7) || 7));
  }
  if (/\bnext week\b/.test(t)) return { from: nextMonday, to: addDays(nextMonday, 6) };
  if (/\bthis week\b/.test(t)) return { from: today, to: addDays(nextMonday, -1) };
  return null;
}

export function findTimes(text: string): { timeFrom?: string; timeTo?: string } {
  const t = text.toLowerCase();
  const m = t.match(/\b(after|before|from|at|around)?\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/);
  if (m) {
    const h = (+m[2] % 12) + (m[4] === "pm" ? 12 : 0), at = `${two(h)}:${m[3] ?? "00"}`;
    if (m[1] === "after" || m[1] === "from") return { timeFrom: at };
    if (m[1] === "before") return { timeTo: at };
    return { timeFrom: at, timeTo: `${two(Math.min(h + 1, 23))}:${m[3] ?? "00"}` };
  }
  if (/\bmorning\b/.test(t)) return { timeTo: "12:00" };
  if (/\bafternoon\b/.test(t)) return { timeFrom: "12:00" };
  return {};
}

/** Reads a booking request without an AI model. Returns null when the message isn't one. */
export function parseWish(text: string, services: Named[], dentists: Named[], today: string): Wish | null {
  const t = text.toLowerCase();
  const serviceId = findService(t, services);
  const dates = findDates(t, today);
  const times = findTimes(t);
  const asks = /\b(book|schedule|appointment|available|availability|slots?|openings?|reserve|want|need)\b/.test(t);
  const isQuestion = /^\s*(how|what|why|does|is|are|do)\b/.test(t) && !dates;
  const isChange = /\b(cancel|resched|move)/.test(t);
  if (isChange || isQuestion || !asks || !(serviceId || dates)) return null;
  const dentistId = dentists.find((d) => t.includes(d.name.toLowerCase().split(" ").at(-1)!))?.id;
  return { serviceId, dentistId, ...(dates ?? {}), ...times };
}
