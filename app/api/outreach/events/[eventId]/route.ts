import { NextRequest, NextResponse } from "next/server";
import { parseEvent } from "@/lib/events";
import { createServerSupabaseClient } from "@/lib/supabase/server";

type Context = { params: Promise<{ eventId: string }> };

export async function PATCH(req: NextRequest, { params }: Context) {
  const { eventId } = await params;
  const parsed = parseEvent(await req.json().catch(() => null));
  if ("error" in parsed) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  const { data, error } = await supabase
    .from("events")
    .update(parsed.fields)
    .eq("id", eventId)
    .eq("user_id", user.id)
    .select()
    .maybeSingle();
  if (error) {
    return NextResponse.json({ error: `Failed to save: ${error.message}` }, { status: 500 });
  }
  if (!data) {
    return NextResponse.json({ error: "Calendar entry not found" }, { status: 404 });
  }
  return NextResponse.json({ event: data });
}

export async function DELETE(_req: NextRequest, { params }: Context) {
  const { eventId } = await params;

  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  const { error } = await supabase
    .from("events")
    .delete()
    .eq("id", eventId)
    .eq("user_id", user.id);
  if (error) {
    return NextResponse.json({ error: `Failed to delete: ${error.message}` }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
