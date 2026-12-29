import "server-only";
import { createClient } from "@supabase/supabase-js";

export interface Subscriber {
  id: string;
  email: string;
  subscribed_at: string;
}

const PAGE = 1000; // Supabase returns at most this many rows per request.

/**
 * The author website's newsletter list. It lives in that site's own Supabase
 * project, read here with its service role key, which bypasses row-level
 * security. Bosun has open signup, so the owner check below is the only thing
 * keeping readers' emails from other Bosun users. Compare user ids, not
 * emails, since an email address can be unconfirmed.
 *
 * Returns null when the list isn't set up or this isn't the owner.
 */
export async function loadSubscribers(userId: string): Promise<Subscriber[] | null> {
  const url = process.env.AUTHOR_SITE_SUPABASE_URL;
  const key = process.env.AUTHOR_SITE_SUPABASE_SERVICE_ROLE_KEY;
  const owner = process.env.AUTHOR_SITE_OWNER_USER_ID;
  if (!url || !key || !owner || userId !== owner) return null;

  const supabase = createClient(url, key, { auth: { persistSession: false } });
  const all: Subscriber[] = [];
  for (;;) {
    const { data, error } = await supabase
      .from("subscribers")
      .select("id, email, subscribed_at")
      .order("subscribed_at", { ascending: false })
      .order("id")
      .range(all.length, all.length + PAGE - 1);
    if (error) throw new Error(error.message);
    all.push(...data);
    if (data.length < PAGE) return all;
  }
}
