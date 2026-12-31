import Link from "next/link";
import type { MediaAsset } from "@/lib/supabase";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  DEAL_KINDS,
  DEAL_STAGES,
  byUrgency,
  formatDueDate,
  formatUsd,
  isOpen,
  type Deal,
  type DealKind,
} from "@/lib/deals";
import { calendarItems, formatTime, type CalendarEvent } from "@/lib/events";
import { visitorToday } from "@/lib/today";
import SendAssetButton from "../SendAssetButton";

export const dynamic = "force-dynamic";

export default async function HubPage() {
  const supabase = await createServerSupabaseClient();
  const today = await visitorToday();
  const [dealsResult, eventsResult, mediaResult, draftsResult, unreadResult] = await Promise.all([
    supabase.from("deals").select("*"),
    supabase
      .from("events")
      .select("*")
      .gte("event_date", today)
      .order("event_date")
      .order("start_time", { nullsFirst: true })
      .limit(3),
    supabase
      .from("media_assets")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(4),
    supabase
      .from("outreach_emails")
      .select("id", { count: "exact", head: true })
      .eq("status", "draft"),
    supabase
      .from("inbox_messages")
      .select("id, from_name, from_email, subject", { count: "exact" })
      .is("read_at", null)
      .order("received_at", { ascending: false })
      .limit(3),
  ]);

  const open = ((dealsResult.data ?? []) as Deal[]).filter(isOpen).sort(byUrgency);
  const media = (mediaResult.data ?? []) as MediaAsset[];
  const drafts = draftsResult.count ?? 0;
  // The Inbox page explains any problem, so the hub just leaves the section out.
  const unread = unreadResult.data ?? [];

  // Deal due dates are listed under "Next up", so only events are needed here.
  const events = calendarItems((eventsResult.data ?? []) as CalendarEvent[], []);

  return (
    <div className="flex flex-col gap-8">
      <h1 className="text-2xl font-semibold tracking-tight">Control Hub</h1>

      {unread.length > 0 && (
        <section>
          <SectionHeader
            title={`New mail (${unreadResult.count ?? unread.length})`}
            href="/outreach/inbox"
            link="Open inbox"
          />
          <ul className="divide-y divide-card-border rounded-lg border border-card-border bg-card">
            {unread.map((m) => (
              <li key={m.id}>
                <Link href={`/outreach/inbox/${m.id}`} className="block p-4 hover:text-accent">
                  <span className="block truncate font-medium">{m.from_name || m.from_email}</span>
                  <span className="block truncate text-sm text-muted">
                    {m.subject || "(no subject)"}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {dealsResult.error ? (
        <LoadError what="deals" message={dealsResult.error.message} />
      ) : (
        <>
          <section aria-label="Open deals by type" className="grid grid-cols-2 gap-3">
            {(Object.keys(DEAL_KINDS) as DealKind[]).map((kind) => {
              const deals = open.filter((d) => d.kind === kind);
              const total = deals.reduce((sum, d) => sum + (d.value_usd ?? 0), 0);
              return (
                <Link
                  key={kind}
                  href={`/outreach/deals?kind=${kind}`}
                  className="rounded-xl border border-card-border bg-card p-4 hover:border-accent"
                >
                  <span className="text-sm text-muted">{DEAL_KINDS[kind]}s</span>
                  <span className="mt-1 block text-lg font-semibold break-words tabular-nums sm:text-2xl">
                    {formatUsd(total)}
                  </span>
                  <span className="text-xs text-muted">{deals.length} open</span>
                </Link>
              );
            })}
          </section>

          <section>
            <SectionHeader title="Next up" href="/outreach/deals" link="All deals" />
            {open.length === 0 ? (
              <p className="text-sm text-muted">No open deals yet.</p>
            ) : (
              <ul className="divide-y divide-card-border rounded-lg border border-card-border bg-card">
                {open.slice(0, 5).map((d) => (
                  <li key={d.id}>
                    <Link
                      href={`/outreach/deals?edit=${d.id}`}
                      className="flex items-center justify-between gap-3 p-4 hover:text-accent"
                    >
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{d.title}</span>
                        <span className="block truncate text-sm text-muted">
                          {d.next_step || d.counterparty || DEAL_KINDS[d.kind]}
                        </span>
                      </span>
                      <span className="shrink-0 text-right text-xs text-muted">
                        <span className="block">{DEAL_STAGES[d.stage]}</span>
                        {d.due_date && (
                          <span
                            className={
                              d.due_date < today
                                ? "font-medium text-red-700 dark:text-red-300"
                                : ""
                            }
                          >
                            {d.due_date < today ? "Overdue: " : "Due "}
                            {formatDueDate(d.due_date)}
                          </span>
                        )}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-3 grid grid-cols-2 gap-3">
              <ActionLink href="/outreach/deals?new=llc">New LLC deal</ActionLink>
              <ActionLink href="/outreach/deals?new=book">New book deal</ActionLink>
            </div>
          </section>
        </>
      )}

      <section>
        <SectionHeader title="Calendar" href="/outreach/calendar" link="Open calendar" />
        {eventsResult.error ? (
          <LoadError what="calendar" message={eventsResult.error.message} />
        ) : events.length === 0 ? (
          <p className="text-sm text-muted">Nothing booked yet.</p>
        ) : (
          <ul className="divide-y divide-card-border rounded-lg border border-card-border bg-card">
            {events.map((e) => (
              <li key={e.key} className="flex items-center justify-between gap-3 p-4">
                <span className="min-w-0">
                  <span className="block truncate font-medium">{e.title}</span>
                  <span className="block text-sm text-muted">{e.label}</span>
                </span>
                <span className="shrink-0 text-right text-xs text-muted">
                  <span className="block">{e.date === today ? "Today" : formatDueDate(e.date)}</span>
                  {e.time && formatTime(e.time)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <SectionHeader title="Cloud" href="/outreach/media" link="Add or see all" />
        {mediaResult.error ? (
          <LoadError what="files" message={mediaResult.error.message} />
        ) : media.length === 0 ? (
          <p className="text-sm text-muted">
            No files yet. Upload manuscripts, covers or contracts, then send them
            to your cloud from here.
          </p>
        ) : (
          <ul className="divide-y divide-card-border rounded-lg border border-card-border bg-card">
            {media.map((asset) => (
              <li key={asset.id} className="flex items-center justify-between gap-3 p-3">
                <span className="min-w-0 truncate text-sm font-medium">
                  {asset.file_name}
                </span>
                <SendAssetButton asset={asset} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <SectionHeader title="Outreach" href="/outreach/subscribers" link="Contacts" />
        <div className="grid grid-cols-2 gap-3">
          <ActionLink href="/outreach/discover">Find contacts</ActionLink>
          <ActionLink href="/outreach/review">
            {drafts > 0 ? `Review drafts (${drafts})` : "Review drafts"}
          </ActionLink>
        </div>
      </section>
    </div>
  );
}

function SectionHeader({ title, href, link }: { title: string; href: string; link: string }) {
  return (
    <div className="mb-3 flex items-baseline justify-between gap-3">
      <h2 className="font-semibold">{title}</h2>
      <Link href={href} className="text-sm text-accent underline underline-offset-2">
        {link}
      </Link>
    </div>
  );
}

function ActionLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="flex min-h-12 items-center justify-center rounded-md border border-card-border bg-card px-3 text-center text-sm font-medium hover:border-accent"
    >
      {children}
    </Link>
  );
}

function LoadError({ what, message }: { what: string; message: string }) {
  return (
    <p className="rounded-md border border-red-500/30 bg-red-500/10 p-4 text-sm">
      Couldn&apos;t load your {what}: {message}. See <code>SETUP.md</code> in the repo.
    </p>
  );
}
