import type { Contact } from "@/lib/supabase";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { byUrgency, type Deal, type DealKind } from "@/lib/deals";
import DealsClient from "./DealsClient";

export const dynamic = "force-dynamic";

export type DealContact = Pick<Contact, "id" | "name" | "organization" | "category">;

export default async function DealsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const supabase = await createServerSupabaseClient();
  const [dealsResult, contactsResult] = await Promise.all([
    supabase.from("deals").select("*"),
    supabase.from("contacts").select("id, name, organization, category").order("organization"),
  ]);

  const error = dealsResult.error ?? contactsResult.error;
  if (error) {
    return (
      <p className="rounded-md border border-red-500/30 bg-red-500/10 p-4 text-sm">
        Couldn&apos;t load your deals: {error.message}. See <code>SETUP.md</code> in the repo.
      </p>
    );
  }

  const isKind = (v: unknown): v is DealKind => v === "llc" || v === "book";
  const contacts = (contactsResult.data ?? []) as DealContact[];
  const contact = contacts.find((c) => c.id === params.contact);

  return (
    <DealsClient
      // Remount when a link changes what should be open.
      key={JSON.stringify(params)}
      initial={((dealsResult.data ?? []) as Deal[]).sort(byUrgency)}
      contacts={contacts}
      initialKind={isKind(params.kind) ? params.kind : "all"}
      editId={typeof params.edit === "string" ? params.edit : null}
      newKind={
        isKind(params.new)
          ? params.new
          : contact
            ? contact.category === "literary_agent" ? "book" : "llc"
            : null
      }
      newContact={contact ?? null}
    />
  );
}
