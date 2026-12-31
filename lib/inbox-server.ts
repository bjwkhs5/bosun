import "server-only";
import { Resend } from "resend";

/**
 * Settings for the author inbox (SETUP.md, step 7). Null until all are set.
 *
 * Bosun has open signup, but there is one author address. The owner id decides
 * who gets its mail and who may reply as it, so check it before doing either.
 */
export function inboxSettings() {
  const apiKey = process.env.INBOX_RESEND_API_KEY;
  const webhookSecret = process.env.INBOX_RESEND_WEBHOOK_SECRET;
  const ownerId = process.env.INBOX_OWNER_USER_ID;
  const from = process.env.INBOX_FROM_EMAIL;
  if (!apiKey || !webhookSecret || !ownerId || !from) return null;
  return { resend: new Resend(apiKey), webhookSecret, ownerId, from };
}

/** The same, but only for the inbox's owner. */
export function inboxFor(userId: string) {
  const settings = inboxSettings();
  return settings?.ownerId === userId ? settings : null;
}
