"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  MAX_REPLY_CHARS,
  type InboxAttachment,
  type InboxMessage,
  type InboxReply,
} from "@/lib/inbox";
import { ALLOWED_ATTACHMENT_TYPES, MAX_FILE_BYTES, formatBytes } from "@/lib/media";

const BUTTON =
  "min-h-11 rounded-md border border-card-border px-4 text-sm font-medium hover:border-accent disabled:opacity-50";

async function call(url: string, method: string, body?: unknown) {
  const res = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Something went wrong. Try again.");
  return data;
}

const messageOf = (err: unknown) => (err instanceof Error ? err.message : String(err));

export default function MessageClient({
  message,
  replies,
  canReply,
  timeZone,
}: {
  message: InboxMessage;
  replies: InboxReply[];
  canReply: boolean;
  timeZone?: string;
}) {
  const router = useRouter();
  const url = `/api/outreach/inbox/${message.id}`;
  const unread = !message.read_at;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const when = (iso: string) =>
    new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short", timeZone }).format(
      new Date(iso)
    );

  // Done here, not while rendering on the server, so a preloaded page doesn't
  // count as read. If it fails, the message just stays unread.
  useEffect(() => {
    if (unread) call(url, "PATCH", { read: true }).then(() => router.refresh(), () => {});
    // Only when a message is opened, or "Mark as unread" would undo itself.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url]);

  async function leave(action: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      router.push("/outreach/inbox");
      router.refresh();
    } catch (err) {
      setError(messageOf(err));
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight break-words">
          {message.subject || "(no subject)"}
        </h1>
        <p className="mt-2 text-sm break-words">
          {message.from_name && <span className="font-medium">{message.from_name} </span>}
          <span className="text-muted">{message.from_email}</span>
        </p>
        <p className="text-sm text-muted">{when(message.received_at)}</p>
        {message.contact_id && (
          <Link
            href={`/outreach/${message.contact_id}`}
            className="text-sm text-accent underline underline-offset-2"
          >
            Open contact
          </Link>
        )}
      </header>

      {!message.sender_ok && (
        <p className="rounded-md border border-amber-500/40 bg-amber-500/10 p-4 text-sm">
          Be careful. Bosun couldn&apos;t confirm this really came from {message.from_email}. Don&apos;t
          share passwords or money details.
        </p>
      )}

      <div className="rounded-lg border border-card-border bg-card p-4 break-words whitespace-pre-wrap">
        {message.body ? (
          <MessageText text={message.body} links={message.sender_ok} />
        ) : (
          <span className="text-muted">This message has no text.</span>
        )}
      </div>

      {message.attachments.length > 0 && (
        <section>
          <h2 className="mb-3 font-semibold">Files</h2>
          <ul className="divide-y divide-card-border rounded-lg border border-card-border bg-card">
            {message.attachments.map((file) => (
              <AttachmentRow key={file.id} file={file} url={`${url}/attachments`} />
            ))}
          </ul>
        </section>
      )}

      {replies.length > 0 && (
        <section>
          <h2 className="mb-3 font-semibold">Your replies</h2>
          <ul className="flex flex-col gap-3">
            {replies.map((r) => (
              <li key={r.id} className="rounded-lg bg-accent-soft p-4">
                <p className="mb-1 text-xs text-muted">{when(r.sent_at)}</p>
                <p className="break-words whitespace-pre-wrap">{r.body}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {canReply && (
        <ReplyForm to={message.reply_to || message.from_email} url={`${url}/reply`} />
      )}

      {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p>}
      <div className="flex flex-wrap gap-3 border-t border-card-border pt-6">
        <button
          type="button"
          disabled={busy}
          onClick={() => leave(() => call(url, "PATCH", { read: false }))}
          className={BUTTON}
        >
          Mark as unread
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            if (window.confirm("Delete this message and your replies to it from Bosun?")) {
              leave(() => call(url, "DELETE"));
            }
          }}
          className={`${BUTTON} text-red-700 dark:text-red-300`}
        >
          Delete
        </button>
      </div>
    </div>
  );
}

/** Plain text with web addresses made tappable. The full address always shows. */
function MessageText({ text, links }: { text: string; links: boolean }) {
  if (!links) return text;
  return text.split(/(https?:\/\/[^\s<>"]*[^\s<>".,;:!?)\]'])/g).map((part, i) =>
    i % 2 === 1 ? (
      <a
        key={i}
        href={part}
        target="_blank"
        rel="noopener noreferrer"
        className="break-all text-accent underline underline-offset-2"
      >
        {part}
      </a>
    ) : (
      part
    )
  );
}

function AttachmentRow({ file, url }: { file: InboxAttachment; url: string }) {
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");
  const [error, setError] = useState<string | null>(null);
  const canSave =
    (ALLOWED_ATTACHMENT_TYPES as readonly string[]).includes(file.type) &&
    file.size <= MAX_FILE_BYTES;

  async function save() {
    setState("saving");
    setError(null);
    try {
      await call(url, "POST", { attachmentId: file.id });
      setState("saved");
    } catch (err) {
      setError(messageOf(err));
      setState("idle");
    }
  }

  return (
    <li className="p-3">
      <div className="flex items-center justify-between gap-3">
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium">{file.name}</span>
          <span className="text-xs text-muted">{formatBytes(file.size)}</span>
        </span>
        {canSave ? (
          <button
            type="button"
            onClick={save}
            disabled={state !== "idle"}
            className={`${BUTTON} shrink-0`}
          >
            {state === "saving" ? "Saving…" : state === "saved" ? "Saved" : "Save to Cloud"}
          </button>
        ) : (
          <span className="shrink-0 text-xs text-muted">Can&apos;t be saved here</span>
        )}
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-700 dark:text-red-300">
          {error}
        </p>
      )}
    </li>
  );
}

function ReplyForm({ to, url }: { to: string; url: string }) {
  const router = useRouter();
  // The same id goes with every try at sending the same words, so tapping Send
  // again after a dropped connection can't send the email twice.
  const [draft, setDraft] = useState({ id: "", body: "" });
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setState("sending");
    setError(null);
    try {
      await call(url, "POST", draft);
      setDraft({ id: "", body: "" });
      setState("sent");
      router.refresh();
    } catch (err) {
      setError(messageOf(err));
      setState("idle");
    }
  }

  return (
    <form onSubmit={send} className="flex flex-col gap-3">
      <label htmlFor="reply" className="font-semibold break-words">
        Reply to {to}
      </label>
      <textarea
        id="reply"
        rows={6}
        required
        maxLength={MAX_REPLY_CHARS}
        readOnly={state === "sending"}
        value={draft.body}
        onChange={(e) => {
          setDraft({ id: crypto.randomUUID(), body: e.target.value });
          setState("idle");
        }}
        className="w-full rounded-md border border-card-border bg-background px-3 py-2 text-base outline-none focus:border-accent"
      />
      {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p>}
      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={state === "sending" || !draft.body.trim()}
          className="min-h-11 rounded-md bg-accent px-5 text-sm font-medium text-accent-foreground hover:opacity-90 disabled:opacity-50"
        >
          {state === "sending" ? "Sending…" : "Send reply"}
        </button>
        <span role="status" className="text-sm text-muted">
          {state === "sent" && "Sent"}
        </span>
      </div>
    </form>
  );
}
