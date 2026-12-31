import { NextRequest, NextResponse } from "next/server";
import type { WebhookEventPayload } from "resend";
import { htmlToText, parseAddress } from "@/lib/inbox";
import { inboxSettings } from "@/lib/inbox-server";
import { getSupabaseAdmin } from "@/lib/supabase";

const MAX_BODY_CHARS = 200_000;

/**
 * Resend calls this when mail arrives. Anyone can reach the URL, so nothing is
 * trusted until the signature checks out. Any answer but 2xx makes Resend try
 * again later, so a passing problem doesn't lose mail.
 */
export async function POST(req: NextRequest) {
  const inbox = inboxSettings();
  if (!inbox) {
    return NextResponse.json({ error: "The inbox isn't set up" }, { status: 503 });
  }

  let event: WebhookEventPayload;
  try {
    event = inbox.resend.webhooks.verify({
      payload: await req.text(),
      headers: {
        id: req.headers.get("svix-id") ?? "",
        timestamp: req.headers.get("svix-timestamp") ?? "",
        signature: req.headers.get("svix-signature") ?? "",
      },
      webhookSecret: inbox.webhookSecret,
    });
  } catch {
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }
  if (event.type !== "email.received") return NextResponse.json({ ok: true });

  // The event only has the envelope. "cid" keeps pictures out of the HTML.
  const { data: email, error } = await inbox.resend.emails.receiving.get(event.data.email_id, {
    html_format: "cid",
  });
  if (error || !email) {
    console.error("Couldn't fetch received email:", error?.message);
    return NextResponse.json({ error: "Couldn't fetch the email" }, { status: 502 });
  }

  const sender = parseAddress(email.from);
  // Not in the library's types yet. Missing on some mail, which isn't suspicious.
  const { authentication } = email as { authentication?: { dmarc?: string } | null };
  const senderOk = authentication?.dmarc !== "fail";
  const supabase = getSupabaseAdmin();

  const { data: contacts } = await supabase
    .from("contacts")
    .select("id, status")
    .eq("user_id", inbox.ownerId)
    .ilike("email", sender.email.replace(/[\\%_]/g, "\\$&"))
    .limit(1);
  const contact = senderOk ? contacts?.[0] : undefined;

  const { data: added, error: saveError } = await supabase
    .from("inbox_messages")
    .upsert(
      {
        user_id: inbox.ownerId,
        contact_id: contact?.id ?? null,
        resend_id: email.id,
        message_id: email.message_id ?? "",
        from_name: sender.name,
        from_email: sender.email,
        reply_to: email.reply_to?.[0] ? parseAddress(email.reply_to[0]).email : "",
        subject: email.subject ?? "",
        body: (email.text?.trim() || htmlToText(email.html ?? "")).slice(0, MAX_BODY_CHARS),
        attachments: (email.attachments ?? [])
          .filter((a) => a.content_disposition !== "inline")
          .map((a) => ({
            id: a.id,
            name: a.filename || "attachment",
            type: a.content_type,
            size: a.size,
          })),
        sender_ok: senderOk,
        received_at: email.created_at,
      },
      // Resend can deliver the same event twice.
      { onConflict: "resend_id", ignoreDuplicates: true }
    )
    .select("id");
  if (saveError) {
    console.error("Couldn't save received email:", saveError.message);
    return NextResponse.json({ error: "Couldn't save the email" }, { status: 500 });
  }

  if (added?.length && contact?.status === "sent") {
    await supabase
      .from("contacts")
      .update({ status: "replied", replied_at: email.created_at })
      .eq("id", contact.id);
  }
  return NextResponse.json({ ok: true });
}
