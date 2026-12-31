import Link from "next/link";
import { notFound } from "next/navigation";
import type { InboxMessage, InboxReply } from "@/lib/inbox";
import { inboxFor } from "@/lib/inbox-server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { visitorTimeZone } from "@/lib/today";
import MessageClient from "./MessageClient";

export const dynamic = "force-dynamic";

export default async function MessagePage({
  params,
}: {
  params: Promise<{ messageId: string }>;
}) {
  const { messageId } = await params;
  const supabase = await createServerSupabaseClient();
  const [{ data: auth }, messageResult, repliesResult, timeZone] = await Promise.all([
    supabase.auth.getUser(),
    supabase.from("inbox_messages").select("*").eq("id", messageId).maybeSingle(),
    supabase
      .from("inbox_replies")
      .select("id, message_id, body, sent_at")
      .eq("message_id", messageId)
      .order("sent_at"),
    visitorTimeZone(),
  ]);

  const error = messageResult.error ?? repliesResult.error;
  if (error) {
    return (
      <p className="rounded-md border border-red-500/30 bg-red-500/10 p-4 text-sm">
        Couldn&apos;t load that message: {error.message}
      </p>
    );
  }
  if (!messageResult.data) notFound();

  return (
    <>
      <Link
        href="/outreach/inbox"
        className="mb-4 inline-flex min-h-11 items-center text-sm text-accent underline underline-offset-2"
      >
        ‹ Inbox
      </Link>
      <MessageClient
        message={messageResult.data as InboxMessage}
        replies={(repliesResult.data ?? []) as InboxReply[]}
        canReply={!!auth.user && !!inboxFor(auth.user.id)}
        timeZone={timeZone}
      />
    </>
  );
}
