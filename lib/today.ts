import { headers } from "next/headers";

/** Today as YYYY-MM-DD where the visitor is. Vercel supplies their timezone. */
export async function visitorToday(): Promise<string> {
  const timeZone = (await headers()).get("x-vercel-ip-timezone") ?? undefined;
  return new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date());
}
