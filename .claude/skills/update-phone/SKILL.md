---
name: update-phone
description: Change or update Bosun on the user's OnePlus, which they call the P Phone, from this Mac. Use when the user asks to update their phone, add a feature, fix a problem, change how Bosun looks or works, or add content such as deals, calendar entries or files.
---

Bosun on the phone has two parts, and they update differently:

- **Everything inside the hub** (deals, calendar, contacts, cloud) is the live
  website. Changes reach the phone when the site is deployed. No install needed.
- **The home screen itself** (dock, app list, hidden apps, sharing) is the
  Android app in `android/`. Changes need an install over adb.

## Features and fixes

Work out which part it belongs to, change it, and test it before it ships. For
a problem, reproduce it first. Website changes go through a pull request, and
reach the phone when it's merged. Tell the user which route a change is taking.

## Content

Deals and calendar entries live in Bosun's Supabase database (`deals`,
`events`). With the Supabase connector on, show the user the exact entries,
get a yes, then insert them with their own `user_id`. Never read or change
another user's rows. Without the connector, or for files, the user adds them
in Bosun. Author website content is in `../author-site/lib/content.ts`.

## Updating the home screen app

1. Make the requested change in `android/`, if there is one.
2. Run `android/update-phone.sh`. It builds, finds the one connected phone and
   installs over the existing app, keeping sign-in and settings.
3. If it finds no phone, walk the user through "Connect the phone" in
   `android/README.md`. Turning on debugging and approving this Mac are theirs
   to do on the phone.
4. Report the script's real output. Don't say the phone is updated unless
   the install printed `Success`.

## Connecting it to the account

The phone has no sign-in page. When the user asks to connect it, or it says it
isn't connected, run `. android/env.sh && node android/connect-phone.mjs` with
the phone plugged in and unlocked. It signs the phone in to the user's own
account, so run it only when they ask, and never print or save the code.

Never run `android/lock-phone.sh` or answer its ownership question for the user.
They run it themselves, after resetting the phone by hand.

Limits: this may be a work phone. Only install or update `app.bosun.launcher`.
Ask before using adb for anything else, such as removing apps, changing
settings or reading data. If a company policy blocks something, stop and tell
the user. Never work around it.
