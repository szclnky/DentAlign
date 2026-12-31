import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getAppointment, loadAvailability } from "@/lib/appointments";
import { getUser } from "@/lib/auth";
import { addDays, isDate } from "@/lib/dates";
import { getDb } from "@/lib/db";

const Query = z.object({ service: z.uuid(), dentist: z.uuid(), from: z.string().refine(isDate), ignore: z.uuid().optional() });

export async function GET(request: NextRequest) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const p = Query.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!p.success) return NextResponse.json({ error: "Check your choices." }, { status: 400 });
  const { service, dentist, from, ignore } = p.data;
  const db = await getDb();
  const own = ignore ? await getAppointment(db, ignore, user) : null;
  const days = await loadAvailability(db, { serviceId: service, dentistId: dentist, from, to: addDays(from, 6), ignoreAppointment: own?.id });
  return NextResponse.json({ days: days.map(({ date, slots }) => ({ date, slots })) }, { headers: { "cache-control": "no-store" } });
}
