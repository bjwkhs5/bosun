"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { EVENT_KINDS, formatTime, type CalendarItem, type EventFields } from "@/lib/events";

const INPUT =
  "min-h-11 w-full rounded-md border border-card-border bg-background px-3 py-2 text-base outline-none focus:border-accent";
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

// Dates are plain YYYY-MM-DD text; UTC keeps the arithmetic free of timezones.
const format = (date: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-US", { ...options, timeZone: "UTC" }).format(new Date(date));

function monthDays(month: string): (string | null)[] {
  const [year, m] = month.split("-").map(Number);
  const blanks = new Date(Date.UTC(year, m - 1, 1)).getUTCDay();
  const count = new Date(Date.UTC(year, m, 0)).getUTCDate();
  return [
    ...Array<null>(blanks).fill(null),
    ...Array.from({ length: count }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`),
  ];
}

function shiftMonth(month: string, by: number): string {
  const [year, m] = month.split("-").map(Number);
  return new Date(Date.UTC(year, m - 1 + by, 1)).toISOString().slice(0, 7);
}

export default function CalendarClient({
  items,
  today,
}: {
  items: CalendarItem[];
  today: string;
}) {
  const router = useRouter();
  const [month, setMonth] = useState(today.slice(0, 7));
  const [selected, setSelected] = useState(today);
  const [editing, setEditing] = useState<CalendarItem | "new" | null>(null);

  const onDay = items.filter((i) => i.date === selected);
  const upcoming = items.filter((i) => i.date >= today && i.date !== selected).slice(0, 8);
  const overdue = items.filter((i) => i.date < today && i.dealId && i.date !== selected);

  function done() {
    setEditing(null);
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Calendar</h1>
        <button
          type="button"
          onClick={() => setEditing("new")}
          className="min-h-11 rounded-md bg-accent px-4 text-sm font-medium text-accent-foreground hover:opacity-90"
        >
          Add to calendar
        </button>
      </div>

      {editing && (
        <EventForm
          key={editing === "new" ? "new" : editing.key}
          id={editing === "new" ? undefined : editing.event?.id}
          event={
            (editing !== "new" && editing.event) || {
              kind: "meeting",
              title: "",
              event_date: selected,
              start_time: null,
              location: "",
              notes: "",
            }
          }
          onDone={done}
          onCancel={() => setEditing(null)}
        />
      )}

      <section aria-label="Month" className="rounded-lg border border-card-border bg-card p-3">
        <div className="mb-2 flex items-center justify-between">
          <MonthButton label="Previous month" onClick={() => setMonth(shiftMonth(month, -1))}>
            ‹
          </MonthButton>
          <h2 className="font-semibold" aria-live="polite">
            {format(`${month}-01`, { month: "long", year: "numeric" })}
          </h2>
          <MonthButton label="Next month" onClick={() => setMonth(shiftMonth(month, 1))}>
            ›
          </MonthButton>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center">
          {WEEKDAYS.map((d) => (
            <span key={d} className="text-xs text-muted">{d}</span>
          ))}
          {monthDays(month).map((day, i) => {
            if (!day) return <span key={`blank-${i}`} />;
            const count = items.filter((item) => item.date === day).length;
            return (
              <button
                key={day}
                type="button"
                onClick={() => setSelected(day)}
                aria-pressed={day === selected}
                aria-current={day === today ? "date" : undefined}
                aria-label={`${format(day, { month: "long", day: "numeric" })}, ${count} ${count === 1 ? "entry" : "entries"}`}
                className={`flex min-h-11 flex-col items-center justify-center rounded-md text-sm tabular-nums ${
                  day === selected
                    ? "bg-accent text-accent-foreground"
                    : day === today
                      ? "bg-accent-soft font-semibold text-accent"
                      : "hover:bg-accent-soft"
                }`}
              >
                {Number(day.slice(8))}
                <span
                  aria-hidden
                  className={`mt-0.5 h-1.5 w-1.5 rounded-full ${count > 0 ? "bg-current" : ""}`}
                />
              </button>
            );
          })}
        </div>
      </section>

      <section>
        <h2 className="mb-3 font-semibold">
          {selected === today ? "Today" : format(selected, { weekday: "long", month: "long", day: "numeric" })}
        </h2>
        {onDay.length > 0 ? (
          <ItemList items={onDay} onEdit={setEditing} />
        ) : (
          <p className="text-sm text-muted">Nothing booked.</p>
        )}
      </section>

      {overdue.length > 0 && (
        <section>
          <h2 className="mb-3 font-semibold text-red-700 dark:text-red-300">Overdue</h2>
          <ItemList items={overdue} onEdit={setEditing} showDate />
        </section>
      )}

      {upcoming.length > 0 && (
        <section>
          <h2 className="mb-3 font-semibold">Coming up</h2>
          <ItemList items={upcoming} onEdit={setEditing} showDate />
        </section>
      )}
    </div>
  );
}

function MonthButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="h-11 w-11 rounded-md text-xl hover:bg-accent-soft"
    >
      {children}
    </button>
  );
}

function ItemList({
  items,
  onEdit,
  showDate,
}: {
  items: CalendarItem[];
  onEdit: (item: CalendarItem) => void;
  showDate?: boolean;
}) {
  const row = "flex w-full items-center justify-between gap-3 p-4 text-left hover:text-accent";
  return (
    <ul className="divide-y divide-card-border rounded-lg border border-card-border bg-card">
      {items.map((item) => {
        const content = (
          <>
            <span className="min-w-0">
              <span className="block break-words font-medium">{item.title}</span>
              <span className="block text-sm text-muted">
                {item.label}
                {item.event?.location && `, ${item.event.location}`}
              </span>
            </span>
            <span className="shrink-0 text-right text-sm text-muted">
              {showDate && (
                <span className="block">{format(item.date, { month: "short", day: "numeric" })}</span>
              )}
              {item.time && <span className="block">{formatTime(item.time)}</span>}
            </span>
          </>
        );
        return (
          <li key={item.key}>
            {item.dealId ? (
              <Link href={`/outreach/deals?edit=${item.dealId}`} className={row}>{content}</Link>
            ) : (
              <button type="button" onClick={() => onEdit(item)} className={row}>{content}</button>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function EventForm({
  id,
  event,
  onDone,
  onCancel,
}: {
  id?: string;
  event: EventFields;
  onDone: () => void;
  onCancel: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function request(method: "POST" | "PATCH" | "DELETE", body?: unknown) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/outreach/events${id ? `/${id}` : ""}`, {
        method,
        headers: { "Content-Type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Something went wrong");
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        request(id ? "PATCH" : "POST", Object.fromEntries(new FormData(e.currentTarget)));
      }}
      className="grid grid-cols-2 gap-4 rounded-lg border border-accent bg-card p-4"
    >
      <Field label="What is it?" wide>
        <input name="title" required autoFocus defaultValue={event.title} className={INPUT} />
      </Field>
      <Field label="Type" wide>
        <select name="kind" defaultValue={event.kind} className={INPUT}>
          {Object.entries(EVENT_KINDS).map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
      </Field>
      <Field label="Date">
        <input name="event_date" type="date" required defaultValue={event.event_date} className={INPUT} />
      </Field>
      <Field label="Time (optional)">
        <input
          name="start_time"
          type="time"
          defaultValue={event.start_time?.slice(0, 5) ?? ""}
          className={INPUT}
        />
      </Field>
      <Field label="Place or link" wide>
        <input name="location" defaultValue={event.location} className={INPUT} />
      </Field>
      <Field label="Notes" wide>
        <textarea name="notes" rows={3} defaultValue={event.notes} className={INPUT} />
      </Field>

      {error && (
        <p role="alert" className="col-span-2 rounded-md border border-red-500/30 bg-red-500/10 p-3 text-sm">
          {error}
        </p>
      )}

      <div className="col-span-2 flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={busy}
          className="min-h-11 rounded-md bg-accent px-5 text-sm font-medium text-accent-foreground hover:opacity-90 disabled:opacity-50"
        >
          {busy ? "Saving…" : "Save"}
        </button>
        <button
          type="button"
          onClick={onCancel}
          disabled={busy}
          className="min-h-11 rounded-md border border-card-border px-4 text-sm"
        >
          Cancel
        </button>
        {id && (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              if (window.confirm("Delete this from your calendar?")) request("DELETE");
            }}
            className="ml-auto min-h-11 rounded-md border border-red-500/30 px-4 text-sm text-red-700 dark:text-red-300"
          >
            Delete
          </button>
        )}
      </div>
    </form>
  );
}

function Field({
  label,
  wide,
  children,
}: {
  label: string;
  wide?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label className={`flex min-w-0 flex-col gap-1.5 text-sm ${wide ? "col-span-2" : ""}`}>
      <span className="font-medium">{label}</span>
      {children}
    </label>
  );
}
