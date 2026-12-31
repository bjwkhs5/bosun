export interface InboxAttachment {
  id: string;
  name: string;
  type: string;
  size: number;
}

export interface InboxMessage {
  id: string;
  user_id: string;
  contact_id: string | null;
  resend_id: string;
  message_id: string;
  from_name: string;
  from_email: string;
  reply_to: string;
  subject: string;
  body: string;
  attachments: InboxAttachment[];
  sender_ok: boolean;
  received_at: string;
  read_at: string | null;
}

export interface InboxReply {
  id: string;
  message_id: string;
  body: string;
  sent_at: string;
}

export const MAX_REPLY_CHARS = 20_000;

/** Splits `"Jane Doe" <jane@example.com>` into its parts. */
export function parseAddress(raw: string): { name: string; email: string } {
  const match = raw.match(/^\s*(.*?)\s*<([^<>]+)>\s*$/);
  const email = (match ? match[2] : raw).trim().toLowerCase();
  const name = match ? match[1].replace(/^"(.*)"$/, "$1").replace(/\\(.)/g, "$1").trim() : "";
  return { name, email };
}

export function replySubject(subject: string): string {
  return /^re:/i.test(subject) ? subject : `Re: ${subject || "(no subject)"}`;
}

const ENTITIES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "’", lsquo: "‘",
  rdquo: "”", ldquo: "“", mdash: "—", ndash: "–", hellip: "…", copy: "©",
};

function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, code: string) => {
    if (code[0] !== "#") return ENTITIES[code.toLowerCase()] ?? whole;
    const n = code[1].toLowerCase() === "x" ? parseInt(code.slice(2), 16) : Number(code.slice(1));
    return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : "";
  });
}

/**
 * Readable text from an HTML-only email. Bosun never shows an email's HTML, so
 * nothing in it can run, or load pictures that tell the sender it was opened.
 */
export function htmlToText(html: string): string {
  const text = html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<(style|script|head|title)\b[\s\S]*?<\/\1\s*>/gi, "")
    .replace(/\s+/g, " ")
    .replace(/<a\b[^>]*?href\s*=\s*["']?(https?:[^"'\s>]+)[^>]*>([\s\S]*?)<\/a\s*>/gi, (_, url, label) => {
      const words = label.replace(/<[^>]*>/g, "").trim();
      return !words || words === url ? ` ${url} ` : `${words} (${url} )`;
    })
    .replace(/<li\b[^>]*>/gi, "\n- ")
    .replace(/<(br|hr)\b[^>]*>/gi, "\n")
    .replace(/<\/(p|div|tr|h[1-6]|table|blockquote|ul|ol)\s*>/gi, "\n")
    .replace(/<[^>]*>/g, "");
  return decodeEntities(text)
    .split("\n")
    .map((line) => line.replace(/[ \t\u00a0]+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
