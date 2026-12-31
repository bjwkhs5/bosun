import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";

/**
 * Signs in the Bosun phone with the one-time code that
 * android/connect-phone.mjs sent it over USB, so it never shows a login page.
 *
 * The code comes in a header, not the URL: that keeps it out of logs and
 * history, and other sites can't add headers to a link, so nobody can trick
 * the phone into a different account.
 */
export async function GET(req: NextRequest) {
  const code = req.headers.get("x-bosun-code");
  if (!code) {
    return NextResponse.json({ error: "Missing code" }, { status: 400 });
  }

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.auth.verifyOtp({ token_hash: code, type: "magiclink" });
  const response = NextResponse.redirect(
    new URL(error ? "/login" : "/outreach/hub", req.url)
  );
  response.headers.set("Cache-Control", "no-store");
  return response;
}
