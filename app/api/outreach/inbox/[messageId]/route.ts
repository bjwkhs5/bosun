import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";

type Context = { params: Promise<{ messageId: string }> };

/** Marks a message read or unread. */
export async function PATCH(req: NextRequest, { params }: Context) {
  const { messageId } = await params;
  const body = await req.json().catch(() => null);
  if (typeof body?.read !== "boolean") {
    return NextResponse.json({ error: "Missing read" }, { status: 400 });
  }

  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const { error } = await supabase
    .from("inbox_messages")
    .update({ read_at: body.read ? new Date().toISOString() : null })
    .eq("id", messageId)
    .eq("user_id", user.id);
  if (error) {
    return NextResponse.json({ error: `Failed to save: ${error.message}` }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: NextRequest, { params }: Context) {
  const { messageId } = await params;
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const { error } = await supabase
    .from("inbox_messages")
    .delete()
    .eq("id", messageId)
    .eq("user_id", user.id);
  if (error) {
    return NextResponse.json({ error: `Failed to delete: ${error.message}` }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
