import { NextRequest, NextResponse } from "next/server";
import { MAX_REPLY_CHARS, replySubject } from "@/lib/inbox";
import { inboxFor } from "@/lib/inbox-server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { createServerSupabaseClient } from "@/lib/supabase/server";

type Context = { params: Promise<{ messageId: string }> };

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export async function POST(req: NextRequest, { params }: Context) {
  const { messageId } = await params;
  const input = await req.json().catch(() => null);
  const text = typeof input?.body === "string" ? input.body.trim() : "";
  if (!text) return NextResponse.json({ error: "Write a reply first" }, { status: 400 });
  if (text.length > MAX_REPLY_CHARS) {
    return NextResponse.json({ error: "That reply is too long" }, { status: 400 });
  }
  if (typeof input.id !== "string" || !UUID.test(input.id)) {
    return NextResponse.json({ error: "Missing id" }, { status: 400 });
  }

  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const inbox = inboxFor(user.id);
  if (!inbox) return NextResponse.json({ error: "The inbox isn't set up" }, { status: 403 });

  const { data: message } = await supabase
    .from("inbox_messages")
    .select("id, message_id, from_email, reply_to, subject")
    .eq("id", messageId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!message) return NextResponse.json({ error: "Message not found" }, { status: 404 });

  const { error: sendError } = await inbox.resend.emails.send(
    {
      from: inbox.from,
      to: message.reply_to || message.from_email,
      subject: replySubject(message.subject),
      text,
      ...(message.message_id
        ? { headers: { "In-Reply-To": message.message_id, References: message.message_id } }
        : {}),
    },
    // The page reuses this id on a retry, so a lost answer can't send it twice.
    { idempotencyKey: input.id }
  );
  if (sendError) {
    return NextResponse.json({ error: `Couldn't send: ${sendError.message}` }, { status: 502 });
  }

  const { data: reply, error } = await getSupabaseAdmin()
    .from("inbox_replies")
    .upsert({ id: input.id, user_id: user.id, message_id: message.id, body: text })
    .select("id, message_id, body, sent_at")
    .single();
  if (error) {
    // It's sent, so don't invite a second try.
    console.error("Reply sent but not saved:", error.message);
    return NextResponse.json({
      reply: { id: input.id, message_id: message.id, body: text, sent_at: new Date().toISOString() },
    });
  }
  return NextResponse.json({ reply });
}
