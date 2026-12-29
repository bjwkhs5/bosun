import { NextRequest, NextResponse } from "next/server";
import { parseDeal } from "@/lib/deals";
import { createServerSupabaseClient } from "@/lib/supabase/server";

type Context = { params: Promise<{ dealId: string }> };

export async function PATCH(req: NextRequest, { params }: Context) {
  const { dealId } = await params;
  const parsed = parseDeal(await req.json().catch(() => null));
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
    .from("deals")
    .update({ ...parsed.fields, updated_at: new Date().toISOString() })
    .eq("id", dealId)
    .eq("user_id", user.id)
    .select()
    .maybeSingle();

  if (error) {
    return NextResponse.json(
      { error: `Failed to update deal: ${error.message}` },
      { status: 500 }
    );
  }
  if (!data) {
    return NextResponse.json({ error: "Deal not found" }, { status: 404 });
  }
  return NextResponse.json({ deal: data });
}

export async function DELETE(_req: NextRequest, { params }: Context) {
  const { dealId } = await params;

  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  const { error } = await supabase
    .from("deals")
    .delete()
    .eq("id", dealId)
    .eq("user_id", user.id);

  if (error) {
    return NextResponse.json(
      { error: `Failed to delete deal: ${error.message}` },
      { status: 500 }
    );
  }
  return NextResponse.json({ ok: true });
}
