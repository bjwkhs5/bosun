# Bosun Setup

Four external services need credentials before the `/outreach` feature
works end to end. Nothing will run without these — the app will show a
clear error pointing at whichever one is missing.

## 1. Supabase (contacts + drafts storage)

1. Open your Supabase project (URL already in `.env.local`).
2. SQL Editor → New query → paste the contents of
   [`supabase/schema.sql`](supabase/schema.sql) → Run.
3. Project Settings → API → copy the **service_role** key (not the anon
   key — this one bypasses RLS, keep it server-side only, never commit it).
4. Put it in `.env.local`:
   ```
   SUPABASE_SERVICE_ROLE_KEY=<paste here>
   ```

`schema.sql` is safe to re-run any time the app adds new tables (it's
all `create table if not exists` / `add column if not exists`) — e.g. it
now also creates a private `attachments` storage bucket and the tables
behind the media library (Media tab: upload a headshot/book cover once,
attach it to any draft from the contact page or Review & Send).

## 2. Cerebras (email drafting + extracting contacts from search results)

1. cloud.cerebras.ai → sign up (email works, no GitHub OAuth needed) →
   create an API key. Genuine free tier, no credit card required.
2. `.env.local`:
   ```
   CEREBRAS_API_KEY=<paste here>
   ```

(Earlier versions of this used OpenAI, then Gemini, then Groq — all hit
either billing walls or account-access issues. Cerebras's free tier has
no such gotchas for plain chat completions.)

## 3. Tavily (web search for contact discovery)

1. tavily.com → sign up → API key is on your dashboard. Free tier (1,000
   searches/month), no credit card required.
2. `.env.local`:
   ```
   TAVILY_API_KEY=<paste here>
   ```

Discovery runs a Tavily search, then has Cerebras extract structured
contacts from the results — agency submission pages, brand
partnerships/press inboxes, named literary agents. It generally won't
find a specific individual marketing manager's private email if that
isn't published anywhere; expect a mix of named contacts and generic
team inboxes, and always sanity-check a contact before sending.

## 4. Resend (send mail)

This is what lets the app actually send an email — only after you click
"Approve & Send" on a specific draft. Nothing sends automatically.

(Earlier versions of this used Outlook SMTP with an app password, but
Microsoft disables basic SMTP auth account-wide for many mailboxes now
— "SmtpClientAuthenticationDisabled" — which made that a dead end short
of the full Microsoft Graph OAuth flow. Resend's API sidesteps that.)

1. resend.com → sign up → create an API key. Free tier, no credit card
   required.
2. `.env.local`:
   ```
   RESEND_API_KEY=<paste here>
   ```
3. Without a verified sending domain, mail sends from
   `onboarding@resend.dev`, not your real address — replies go to
   `EMAIL_USER` via the reply-to header instead. To send *from* your own
   domain, verify it in the Resend dashboard (Domains → Add), then set:
   ```
   RESEND_FROM_EMAIL=You <you@yourdomain.com>
   ```

## 5. Accounts (one-time migration to multi-user)

The app now has real signup/login (Supabase Auth, email+password) with
every user's data isolated by Postgres row-level security — no more
shared password gate. Existing data needs a one-time migration:

1. Re-run [`supabase/schema.sql`](supabase/schema.sql) (safe, idempotent
   — adds the new nullable `user_id` columns).
2. Deploy/run the app, go to `/signup`, create your real account. If
   Supabase's confirmation email doesn't show up quickly, Dashboard →
   Authentication → Providers → Email → toggle off "Confirm email" for
   faster local testing (turn it back on before anyone else signs up).
3. In the SQL Editor, run `select id, email from auth.users;` to find
   your new user id.
4. Open [`supabase/migrate_to_multitenant.sql`](supabase/migrate_to_multitenant.sql),
   replace the placeholder UUID with your real one, and run the whole
   file **once**. Take a backup first (Dashboard → Database → Backups) —
   this is not re-runnable and not undoable. It backfills all your
   existing contacts/drafts/media onto your new account, locks the
   columns down, and turns on the RLS policies that enforce isolation.
5. Sign back in — your existing data should reappear under your account.

## 6. Control Hub

1. SQL Editor → New query → run [`supabase/add_deals.sql`](supabase/add_deals.sql),
   then [`supabase/add_calendar.sql`](supabase/add_calendar.sql). They need
   step 5 done first, only add new tables, and are safe to re-run.
2. "Send to cloud" needs no setup: on Android it opens the share sheet, and
   you pick your cloud app there (the app has to be installed and signed in).
   Browsers that can't share a file download it instead.

3. To show your author website's email letter signups under Contacts, add
   these to `.env.local` and to Vercel (Settings → Environment Variables,
   then redeploy):
   ```
   AUTHOR_SITE_SUPABASE_URL=<NEXT_PUBLIC_SUPABASE_URL from author-site/.env.local>
   AUTHOR_SITE_SUPABASE_SERVICE_ROLE_KEY=<SUPABASE_SERVICE_ROLE_KEY from author-site/.env.local>
   AUTHOR_SITE_OWNER_USER_ID=<your user id in Bosun, from step 5.3>
   ```
   Only the account with that user id can see the list. Never give these
   names a `NEXT_PUBLIC_` prefix, which would publish the key.

To install on Android: open the live site in Chrome → ⋮ → Add to Home
screen → Install. It opens on the Hub.

## 7. Inbox (author email in Bosun)

Mail to your author address keeps going to your normal inbox. A second copy
goes to Resend, which hands it to Bosun. Replies are sent from your author
address. Resend's free plan covers 100 emails a day and 3,000 a month, sent
and received together. Past that, Bosun may stop getting mail, but your
normal inbox still does.

1. Supabase → SQL Editor → New query → run
   [`supabase/add_inbox.sql`](supabase/add_inbox.sql). Safe to re-run.
2. resend.com → API Keys → Create → name it `bosun-inbox`, permission
   **Full access** (a "Sending access" key can't read mail). The author site
   keeps its own key.
3. resend.com → Webhooks → Add → URL
   `https://<your live Bosun site>/api/webhooks/resend`, event
   **email.received**. Copy its signing secret (`whsec_...`).
4. Vercel → Bosun project → Settings → Environment Variables, then redeploy:
   ```
   INBOX_RESEND_API_KEY=<key from step 2>
   INBOX_RESEND_WEBHOOK_SECRET=<secret from step 3>
   INBOX_OWNER_USER_ID=<your user id in Bosun, from step 5.3>
   INBOX_FROM_EMAIL=Your Name <author@yourdomain.com>
   ```
   Only that account sees the mail and can reply. Never give these names a
   `NEXT_PUBLIC_` prefix. The domain must be verified in Resend for sending.
5. resend.com → Emails → Receiving → ⋮ → Receiving address. It ends in
   `.resend.app`; any name in front works, such as `author@<id>.resend.app`.
6. Porkbun → your domain → Email forwarding → add that address as another
   recipient for your author address. **Keep the one that's there.**
7. Send your author address an email from another account. It should show up
   on the Hub within a minute or so. If it doesn't, Resend → Webhooks shows
   what Bosun answered.

Files stay with Resend until you tap Save to Cloud, so save ones you need.

## Running it

```
npm run dev
```

Then sign in and visit `/outreach` — start on the **Profile** tab
(your bio/book/ask feeds every drafted email), then **Discover**, then
generate + review + send from a contact's page.
