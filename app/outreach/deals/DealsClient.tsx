"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  DEAL_KINDS,
  DEAL_STAGES,
  byUrgency,
  dealSummary,
  formatDueDate,
  formatUsd,
  isOpen,
  type Deal,
  type DealFields,
  type DealKind,
} from "@/lib/deals";
import SendToCloudButton from "../SendToCloudButton";
import type { DealContact } from "./page";

const INPUT =
  "min-h-11 w-full rounded-md border border-card-border bg-background px-3 py-2 text-base outline-none focus:border-accent";

export default function DealsClient({
  initial,
  contacts,
  initialKind,
  editId,
  newKind,
  newContact,
}: {
  initial: Deal[];
  contacts: DealContact[];
  initialKind: DealKind | "all";
  editId: string | null;
  newKind: DealKind | null;
  newContact: DealContact | null;
}) {
  const router = useRouter();
  const [deals, setDeals] = useState(initial);
  const [kind, setKind] = useState(initialKind);
  const [editing, setEditing] = useState<string | null>(newKind ? "new" : editId);

  const shown = deals.filter((d) => kind === "all" || d.kind === kind);
  const groups = [
    { title: "Open", items: shown.filter(isOpen) },
    { title: "Closed", items: shown.filter((d) => !isOpen(d)) },
  ];

  function blankDeal(): DealFields {
    const dealKind = newKind ?? (kind === "all" ? "llc" : kind);
    // Reuse the name signed on the latest deal of this type.
    const latest = deals
      .filter((d) => d.kind === dealKind && d.signing_as)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
    return {
      contact_id: newContact?.id ?? null,
      kind: dealKind,
      title: "",
      counterparty: newContact?.organization ?? "",
      signing_as: latest?.signing_as ?? "",
      stage: "lead",
      value_usd: null,
      next_step: "",
      due_date: null,
      notes: "",
    };
  }

  function saved(deal: Deal) {
    setDeals((prev) => [...prev.filter((d) => d.id !== deal.id), deal].sort(byUrgency));
    setEditing(null);
    router.refresh();
  }

  function deleted(id: string) {
    setDeals((prev) => prev.filter((d) => d.id !== id));
    setEditing(null);
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Deals</h1>
        {editing !== "new" && (
          <button
            type="button"
            onClick={() => setEditing("new")}
            className="min-h-11 rounded-md bg-accent px-4 text-sm font-medium text-accent-foreground hover:opacity-90"
          >
            New deal
          </button>
        )}
      </div>

      {editing === "new" && (
        <DealForm
          deal={blankDeal()}
          contacts={contacts}
          onSaved={saved}
          onCancel={() => setEditing(null)}
        />
      )}

      <div className="flex gap-2" role="group" aria-label="Filter deals">
        {(["all", "llc", "book"] as const).map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={kind === k}
            onClick={() => setKind(k)}
            className={`min-h-10 rounded-full border px-4 text-sm ${
              kind === k
                ? "border-accent bg-accent text-accent-foreground"
                : "border-card-border text-muted hover:border-accent"
            }`}
          >
            {k === "all" ? "All" : `${DEAL_KINDS[k]}s`}
          </button>
        ))}
      </div>

      {shown.length === 0 && <p className="text-sm text-muted">No deals here yet.</p>}

      {groups.map(
        ({ title, items }) =>
          items.length > 0 && (
            <section key={title}>
              <h2 className="mb-3 font-semibold">{title}</h2>
              <ul className="flex flex-col gap-3">
                {items.map((deal) => (
                  <li key={deal.id}>
                    {editing === deal.id ? (
                      <DealForm
                        deal={deal}
                        id={deal.id}
                        contacts={contacts}
                        onSaved={saved}
                        onDeleted={deleted}
                        onCancel={() => setEditing(null)}
                      />
                    ) : (
                      <DealCard deal={deal} onEdit={() => setEditing(deal.id)} />
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )
      )}
    </div>
  );
}

function DealCard({ deal, onEdit }: { deal: Deal; onEdit: () => void }) {
  return (
    <article className="rounded-lg border border-card-border bg-card p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-medium break-words">{deal.title}</h3>
          <p className="text-sm text-muted">
            {DEAL_KINDS[deal.kind]}
            {deal.counterparty && ` with ${deal.counterparty}`}
          </p>
        </div>
        <div className="shrink-0 text-right">
          {deal.value_usd !== null && (
            <p className="font-medium tabular-nums">{formatUsd(deal.value_usd)}</p>
          )}
          <p className="text-sm text-muted">{DEAL_STAGES[deal.stage]}</p>
        </div>
      </div>
      {(deal.next_step || deal.due_date) && (
        <p className="mt-3 text-sm">
          {deal.next_step}
          {deal.due_date && (
            <span className="text-muted">
              {deal.next_step && ", "}due {formatDueDate(deal.due_date)}
            </span>
          )}
        </p>
      )}
      <div className="mt-3 flex items-start justify-end gap-2">
        <button
          type="button"
          onClick={onEdit}
          className="min-h-10 rounded-md border border-card-border px-4 text-xs font-medium hover:border-accent"
        >
          Edit
        </button>
        <SendToCloudButton
          label="Send summary to cloud"
          getFile={() =>
            new File(
              [dealSummary(deal)],
              `${deal.title.replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "deal"}.txt`,
              { type: "text/plain" }
            )
          }
        />
      </div>
    </article>
  );
}

function DealForm({
  deal,
  id,
  contacts,
  onSaved,
  onDeleted,
  onCancel,
}: {
  deal: DealFields;
  id?: string;
  contacts: DealContact[];
  onSaved: (deal: Deal) => void;
  onDeleted?: (id: string) => void;
  onCancel: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function request(method: "POST" | "PATCH" | "DELETE", body?: unknown) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/outreach/deals${id ? `/${id}` : ""}`, {
        method,
        headers: { "Content-Type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Something went wrong");
      return data;
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setBusy(false);
      return null;
    }
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const values = Object.fromEntries(new FormData(e.currentTarget));
    const data = await request(id ? "PATCH" : "POST", values);
    if (data) onSaved(data.deal);
  }

  async function remove() {
    if (!id || !window.confirm("Delete this deal? This can't be undone.")) return;
    if (await request("DELETE")) onDeleted?.(id);
  }

  return (
    <form
      onSubmit={submit}
      className="grid gap-4 rounded-lg border border-accent bg-card p-4 sm:grid-cols-2"
    >
      <Field label="Deal name" wide>
        <input name="title" required defaultValue={deal.title} className={INPUT} />
      </Field>
      <Field label="Type">
        <select name="kind" defaultValue={deal.kind} className={INPUT}>
          {Object.entries(DEAL_KINDS).map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
      </Field>
      <Field label="Stage">
        <select name="stage" defaultValue={deal.stage} className={INPUT}>
          {Object.entries(DEAL_STAGES).map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
      </Field>
      <Field label="Who it's with">
        <input
          name="counterparty"
          defaultValue={deal.counterparty}
          placeholder="Company, publisher or agent"
          className={INPUT}
        />
      </Field>
      <Field label="Signing as">
        <input
          name="signing_as"
          defaultValue={deal.signing_as}
          placeholder="Your LLC or author name"
          className={INPUT}
        />
      </Field>
      <Field label="Value (USD)">
        <input
          name="value_usd"
          inputMode="decimal"
          defaultValue={deal.value_usd ?? ""}
          className={INPUT}
        />
      </Field>
      <Field label="Due date">
        <input name="due_date" type="date" defaultValue={deal.due_date ?? ""} className={INPUT} />
      </Field>
      <Field label="Next step" wide>
        <input
          name="next_step"
          defaultValue={deal.next_step}
          placeholder="e.g. Send signed contract back"
          className={INPUT}
        />
      </Field>
      <Field label="Linked contact" wide>
        <select name="contact_id" defaultValue={deal.contact_id ?? ""} className={INPUT}>
          <option value="">None</option>
          {contacts.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name ? `${c.name}, ${c.organization}` : c.organization}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Terms and notes" wide>
        <textarea name="notes" rows={4} defaultValue={deal.notes} className={INPUT} />
      </Field>

      {error && (
        <p role="alert" className="rounded-md border border-red-500/30 bg-red-500/10 p-3 text-sm sm:col-span-2">
          {error}
        </p>
      )}

      <div className="flex flex-wrap gap-2 sm:col-span-2">
        <button
          type="submit"
          disabled={busy}
          className="min-h-11 rounded-md bg-accent px-5 text-sm font-medium text-accent-foreground hover:opacity-90 disabled:opacity-50"
        >
          {busy ? "Saving…" : "Save deal"}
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
            onClick={remove}
            disabled={busy}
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
    <label className={`flex flex-col gap-1.5 text-sm ${wide ? "sm:col-span-2" : ""}`}>
      <span className="font-medium">{label}</span>
      {children}
    </label>
  );
}
