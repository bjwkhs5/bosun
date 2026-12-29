import { calendarItems, type CalendarEvent } from "@/lib/events";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { visitorToday } from "@/lib/today";
import CalendarClient from "./CalendarClient";

export const dynamic = "force-dynamic";

export default async function CalendarPage() {
  const supabase = await createServerSupabaseClient();
  const [eventsResult, dealsResult] = await Promise.all([
    supabase.from("events").select("*").order("event_date", { ascending: false }).limit(1000),
    supabase.from("deals").select("id, title, stage, due_date").not("due_date", "is", null),
  ]);

  const error = eventsResult.error ?? dealsResult.error;
  if (error) {
    return (
      <p className="rounded-md border border-red-500/30 bg-red-500/10 p-4 text-sm">
        Couldn&apos;t load your calendar: {error.message}. See <code>SETUP.md</code> in the repo.
      </p>
    );
  }

  return (
    <CalendarClient
      items={calendarItems((eventsResult.data ?? []) as CalendarEvent[], dealsResult.data ?? [])}
      today={await visitorToday()}
    />
  );
}
