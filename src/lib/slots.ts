import { toTime } from "./dates";

/** Booking rule kept from the original demo: starts from 9:00 AM to 4:00 PM, every 30 minutes. */
export const SLOT_STARTS = Array.from({ length: 15 }, (_, i) => 540 + i * 30);

export type Slot = { time: string; available: boolean; reason?: "past" | "booked" | "closed" };
export type Busy = { start: number; end: number };

export function buildSlots(o: { hours: Busy | null; busy: Busy[]; duration: number; nowMin: number | null }): Slot[] {
  return SLOT_STARTS.map((start) => {
    const end = start + o.duration;
    const reason =
      !o.hours || start < o.hours.start || end > o.hours.end ? "closed"
      : o.nowMin !== null && start <= o.nowMin ? "past"
      : o.busy.some((b) => start < b.end && end > b.start) ? "booked"
      : undefined;
    return { time: toTime(start), available: !reason, reason };
  });
}
