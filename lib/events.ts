import { isDate } from "./dates";
import { isOpen, type Deal } from "./deals";

export const EVENT_KINDS = {
  booking: "Booking",
  meeting: "Meeting",
  deadline: "Deadline",
} as const;
export type EventKind = keyof typeof EVENT_KINDS;

export interface EventFields {
  kind: EventKind;
  title: string;
  event_date: string; // YYYY-MM-DD
  start_time: string | null; // HH:MM or HH:MM:SS
  location: string;
  notes: string;
}

export interface CalendarEvent extends EventFields {
  id: string;
  user_id: string;
  created_at: string;
}

/** One line on the calendar: an event, or an open deal's due date. */
export interface CalendarItem {
  key: string;
  date: string;
  time: string | null;
  title: string;
  label: string;
  event?: CalendarEvent;
  dealId?: string;
}

export function calendarItems(
  events: CalendarEvent[],
  deals: Pick<Deal, "id" | "title" | "stage" | "due_date">[]
): CalendarItem[] {
  const items: CalendarItem[] = events.map((event) => ({
    key: event.id,
    date: event.event_date,
    time: event.start_time,
    title: event.title,
    label: EVENT_KINDS[event.kind],
    event,
  }));
  for (const deal of deals) {
    if (!deal.due_date || !isOpen(deal)) continue;
    items.push({
      key: `deal-${deal.id}`,
      date: deal.due_date,
      time: null,
      title: deal.title,
      label: "Deal due",
      dealId: deal.id,
    });
  }
  return items.sort((a, b) =>
    `${a.date} ${a.time ?? ""}`.localeCompare(`${b.date} ${b.time ?? ""}`)
  );
}

export function formatTime(time: string): string {
  const [hour, minute] = time.split(":").map(Number);
  return `${hour % 12 || 12}:${String(minute).padStart(2, "0")} ${hour < 12 ? "AM" : "PM"}`;
}

/** Validates a request body. Returns the cleaned fields or a message. */
export function parseEvent(body: unknown): { fields: EventFields } | { error: string } {
  if (!body || typeof body !== "object") return { error: "Invalid calendar entry" };
  const b = body as Record<string, unknown>;
  const text = (key: string) => (typeof b[key] === "string" ? b[key].trim() : "");

  const kind = text("kind");
  const title = text("title");
  const date = text("event_date");
  const time = text("start_time");
  if (!Object.hasOwn(EVENT_KINDS, kind)) return { error: "Choose a type" };
  if (!title) return { error: "Give it a name" };
  if (!isDate(date)) return { error: "Choose a date" };
  if (time && !/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(time)) {
    return { error: "Invalid time" };
  }
  return {
    fields: {
      kind: kind as EventKind,
      title,
      event_date: date,
      start_time: time || null,
      location: text("location"),
      notes: text("notes"),
    },
  };
}
