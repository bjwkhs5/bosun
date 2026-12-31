import { headers } from "next/headers";

/** The visitor's timezone, which Vercel supplies. */
export async function visitorTimeZone(): Promise<string | undefined> {
  return (await headers()).get("x-vercel-ip-timezone") ?? undefined;
}

/** Today as YYYY-MM-DD where the visitor is. */
export async function visitorToday(): Promise<string> {
  return new Intl.DateTimeFormat("en-CA", { timeZone: await visitorTimeZone() }).format(new Date());
}
