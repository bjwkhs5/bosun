import Link from "next/link";
import type { InboxMessage } from "@/lib/inbox";
import { inboxFor } from "@/lib/inbox-server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { visitorTimeZone } from "@/lib/today";

export const dynamic = "force-dynamic";

const SHOWN = 100;

type Row = Pick<
  InboxMessage,
  "id" | "from_name" | "from_email" | "subject" | "received_at" | "read_at" | "attachments"
>;

export default async function InboxPage() {
  const supabase = await createServerSupabaseClient();
  const [{ data: auth }, { data, error }, timeZone] = await Promise.all([
    supabase.auth.getUser(),
    supabase
      .from("inbox_messages")
      .select("id, from_name, from_email, subject, received_at, read_at, attachments")
      .order("received_at", { ascending: false })
      .limit(SHOWN),
    visitorTimeZone(),
  ]);
  const messages = (data ?? []) as Row[];
  const connected = !!auth.user && !!inboxFor(auth.user.id);
  const date = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone });

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold tracking-tight">Inbox</h1>

      {error ? (
        <p className="rounded-md border border-red-500/30 bg-red-500/10 p-4 text-sm">
          Couldn&apos;t load your inbox: {error.message}. See step 7 in <code>SETUP.md</code>.
        </p>
      ) : messages.length === 0 ? (
        <p className="text-sm text-muted">
          {connected
            ? "No mail yet. New messages to your author address show up here."
            : "Your author email isn't connected yet. See step 7 in SETUP.md."}
        </p>
      ) : (
        <ul className="divide-y divide-card-border rounded-lg border border-card-border bg-card">
          {messages.map((m) => (
            <li key={m.id}>
              <Link
                href={`/outreach/inbox/${m.id}`}
                className="flex items-start justify-between gap-3 p-4 hover:text-accent"
              >
                <span className="min-w-0">
                  <span className={`block truncate ${m.read_at ? "" : "font-semibold"}`}>
                    {!m.read_at && (
                      <span className="mr-2 inline-block h-2 w-2 rounded-full bg-accent align-middle">
                        <span className="sr-only">Unread</span>
                      </span>
                    )}
                    {m.from_name || m.from_email}
                  </span>
                  <span className="block truncate text-sm text-muted">
                    {m.subject || "(no subject)"}
                  </span>
                </span>
                <span className="shrink-0 text-right text-xs text-muted">
                  <span className="block">{date.format(new Date(m.received_at))}</span>
                  {m.attachments.length > 0 &&
                    `${m.attachments.length} ${m.attachments.length === 1 ? "file" : "files"}`}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {messages.length === SHOWN && (
        <p className="text-sm text-muted">Showing your newest {SHOWN} messages.</p>
      )}
    </div>
  );
}
