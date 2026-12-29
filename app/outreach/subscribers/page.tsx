import { loadSubscribers, type Subscriber } from "@/lib/subscribers";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import ContactsTabs from "../ContactsTabs";
import SubscribersClient from "./SubscribersClient";

export const dynamic = "force-dynamic";

export default async function SubscribersPage() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  let subscribers: Subscriber[] | null = null;
  let loadError: string | null = null;
  try {
    subscribers = user && (await loadSubscribers(user.id));
  } catch (err) {
    loadError = err instanceof Error ? err.message : String(err);
  }

  return (
    <>
      <ContactsTabs current="letter" />
      {loadError ? (
        <p className="rounded-md border border-red-500/30 bg-red-500/10 p-4 text-sm">
          Couldn&apos;t load your email letter list: {loadError}
        </p>
      ) : subscribers ? (
        <SubscribersClient subscribers={subscribers} />
      ) : (
        <p className="text-sm text-muted">
          No email letter is connected to this account. See step 6 in{" "}
          <code>SETUP.md</code> to connect your author website&apos;s signups.
        </p>
      )}
    </>
  );
}
