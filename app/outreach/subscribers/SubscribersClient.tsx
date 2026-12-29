"use client";

import { useState } from "react";
import type { Subscriber } from "@/lib/subscribers";
import SendToCloudButton from "../SendToCloudButton";

const PAGE = 100; // Drawing thousands of rows at once makes a phone stutter.

const signupDate = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC", // The same on the server and the phone.
});

/** Signups are typed by strangers, so stop spreadsheets reading them as formulas. */
function csvCell(text: string): string {
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
}

export default function SubscribersClient({ subscribers }: { subscribers: Subscriber[] }) {
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const [copied, setCopied] = useState<string | null>(null);
  const shown = subscribers.filter((s) => s.email.includes(query.trim().toLowerCase()));

  async function copyAll() {
    try {
      await navigator.clipboard.writeText(subscribers.map((s) => s.email).join(", "));
      setCopied("Copied. Paste into Bcc so readers can't see each other.");
    } catch {
      setCopied("Couldn't copy. Send the list to your cloud instead.");
    }
  }

  function listFile() {
    const rows = subscribers.map((s) => `${csvCell(s.email)},${s.subscribed_at.slice(0, 10)}`);
    return new File([["email,signed_up", ...rows, ""].join("\n")], "email-letter.csv", {
      type: "text/csv",
    });
  }

  if (subscribers.length === 0) {
    return (
      <p className="text-sm text-muted">
        No signups yet. Readers who join on your author website will appear here.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p>
          <span className="text-2xl font-semibold tabular-nums">{subscribers.length}</span>{" "}
          <span className="text-sm text-muted">
            {subscribers.length === 1 ? "reader" : "readers"}
          </span>
        </p>
        <div className="flex items-start gap-2">
          <button
            type="button"
            onClick={copyAll}
            className="min-h-10 rounded-md border border-card-border px-3 text-xs font-medium hover:border-accent"
          >
            Copy all
          </button>
          <SendToCloudButton label="Send list to cloud" getFile={listFile} />
        </div>
      </div>
      <p role="status" className="text-sm text-muted empty:hidden">{copied}</p>

      <input
        type="search"
        aria-label="Search readers"
        placeholder="Search readers"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setLimit(PAGE);
        }}
        className="min-h-11 rounded-md border border-card-border bg-card px-3 text-base outline-none focus:border-accent"
      />

      {shown.length === 0 ? (
        <p className="text-sm text-muted">No readers match that search.</p>
      ) : (
        <ul className="divide-y divide-card-border rounded-lg border border-card-border bg-card">
          {shown.slice(0, limit).map((s) => (
            <li key={s.id} className="flex flex-wrap items-baseline justify-between gap-x-3 p-3">
              <a href={`mailto:${encodeURIComponent(s.email)}`} className="min-w-0 break-all hover:text-accent">
                {s.email}
              </a>
              <span className="text-xs text-muted">
                {signupDate.format(new Date(s.subscribed_at))}
              </span>
            </li>
          ))}
        </ul>
      )}
      {shown.length > limit && (
        <button
          type="button"
          onClick={() => setLimit(limit + PAGE)}
          className="min-h-11 rounded-md border border-card-border text-sm font-medium hover:border-accent"
        >
          Show more ({shown.length - limit} left)
        </button>
      )}
    </div>
  );
}
