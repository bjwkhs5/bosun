import { isDate } from "./dates";

export const DEAL_KINDS = { llc: "LLC deal", book: "Book deal" } as const;
export type DealKind = keyof typeof DEAL_KINDS;

export const DEAL_STAGES = {
  lead: "Lead",
  negotiating: "Negotiating",
  contract: "Contract out",
  signed: "Signed",
  paid: "Paid",
  lost: "Lost",
} as const;
export type DealStage = keyof typeof DEAL_STAGES;

export interface DealFields {
  contact_id: string | null;
  kind: DealKind;
  title: string;
  counterparty: string;
  signing_as: string;
  stage: DealStage;
  value_usd: number | null;
  next_step: string;
  due_date: string | null; // YYYY-MM-DD
  notes: string;
}

export interface Deal extends DealFields {
  id: string;
  user_id: string;
  created_at: string;
  updated_at: string;
}

export function isOpen(deal: Pick<Deal, "stage">): boolean {
  return deal.stage !== "paid" && deal.stage !== "lost";
}

/** Dated deals first, soonest at the top, then most recently updated. */
export function byUrgency(a: Deal, b: Deal): number {
  if (a.due_date !== b.due_date) {
    if (!a.due_date) return 1;
    if (!b.due_date) return -1;
    return a.due_date < b.due_date ? -1 : 1;
  }
  return b.updated_at.localeCompare(a.updated_at);
}

export function formatUsd(value: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
  }).format(value);
}

export function formatDueDate(date: string): string {
  // Date-only values parse as UTC midnight, so format in UTC to keep the day.
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(date));
}

/** Validates a request body. Returns the cleaned fields or a message. */
export function parseDeal(body: unknown): { fields: DealFields } | { error: string } {
  if (!body || typeof body !== "object") return { error: "Invalid deal" };
  const b = body as Record<string, unknown>;
  const text = (key: string) => (typeof b[key] === "string" ? b[key].trim() : "");

  const kind = text("kind");
  const stage = text("stage");
  const title = text("title");
  if (!Object.hasOwn(DEAL_KINDS, kind)) return { error: "Choose LLC deal or book deal" };
  if (!Object.hasOwn(DEAL_STAGES, stage)) return { error: "Invalid stage" };
  if (!title) return { error: "Give the deal a name" };

  const rawValue = String(b.value_usd ?? "").replace(/[$,\s]/g, "");
  const value = rawValue === "" ? null : Number(rawValue);
  if (value !== null && !(value >= 0 && value < 1e10)) {
    return { error: "Value must be a dollar amount" };
  }

  const dueDate = text("due_date");
  if (dueDate && !isDate(dueDate)) return { error: "Invalid due date" };

  return {
    fields: {
      contact_id: text("contact_id") || null,
      kind: kind as DealKind,
      title,
      counterparty: text("counterparty"),
      signing_as: text("signing_as"),
      stage: stage as DealStage,
      value_usd: value,
      next_step: text("next_step"),
      due_date: dueDate || null,
      notes: text("notes"),
    },
  };
}

export function dealSummary(deal: Deal): string {
  const rows: [string, string][] = [
    ["Type", DEAL_KINDS[deal.kind]],
    ["Stage", DEAL_STAGES[deal.stage]],
    ["With", deal.counterparty],
    ["Signing as", deal.signing_as],
    ["Value", deal.value_usd === null ? "" : formatUsd(deal.value_usd)],
    ["Next step", deal.next_step],
    ["Due", deal.due_date ? formatDueDate(deal.due_date) : ""],
  ];
  const lines = rows.filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`);
  return [deal.title, "", ...lines, ...(deal.notes ? ["", "Notes", deal.notes] : []), ""].join("\n");
}
