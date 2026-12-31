import { NextRequest, NextResponse } from "next/server";
import type { InboxAttachment } from "@/lib/inbox";
import { inboxFor } from "@/lib/inbox-server";
import { mediaProblem, saveMedia } from "@/lib/save-media";
import { createServerSupabaseClient } from "@/lib/supabase/server";

type Context = { params: Promise<{ messageId: string }> };

/** Copies one attachment from Resend into the user's Cloud. */
export async function POST(req: NextRequest, { params }: Context) {
  const { messageId } = await params;
  const input = await req.json().catch(() => null);

  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const inbox = inboxFor(user.id);
  if (!inbox) return NextResponse.json({ error: "The inbox isn't set up" }, { status: 403 });

  const { data: message } = await supabase
    .from("inbox_messages")
    .select("resend_id, attachments")
    .eq("id", messageId)
    .eq("user_id", user.id)
    .maybeSingle();
  const file = (message?.attachments as InboxAttachment[] | undefined)?.find(
    (a) => a.id === input?.attachmentId
  );
  if (!message || !file) {
    return NextResponse.json({ error: "Attachment not found" }, { status: 404 });
  }
  const problem = mediaProblem(file.type, file.size);
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });

  try {
    const { data, error } = await inbox.resend.emails.receiving.attachments.get({
      emailId: message.resend_id,
      id: file.id,
    });
    if (error || !data) throw new Error("Resend no longer has that file. Check your other inbox.");
    const download = await fetch(data.download_url, { signal: AbortSignal.timeout(30_000) });
    if (!download.ok) throw new Error("Couldn't download that file. Try again.");
    const bytes = await download.arrayBuffer();
    const tooBig = mediaProblem(file.type, bytes.byteLength);
    if (tooBig) return NextResponse.json({ error: tooBig }, { status: 400 });

    const mediaAsset = await saveMedia(user.id, { name: file.name, type: file.type, bytes });
    return NextResponse.json({ mediaAsset });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 502 }
    );
  }
}
