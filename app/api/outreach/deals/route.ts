import { NextRequest, NextResponse } from "next/server";
import { parseDeal } from "@/lib/deals";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export async function POST(req: NextRequest) {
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
    .insert({ ...parsed.fields, user_id: user.id })
    .select()
    .single();

  if (error) {
    return NextResponse.json(
      { error: `Failed to save deal: ${error.message}` },
      { status: 500 }
    );
  }
  return NextResponse.json({ deal: data });
}
