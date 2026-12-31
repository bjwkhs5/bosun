# Bosun home screen for Android

A small launcher app that makes the live Bosun hub your phone's home screen,
with a dock and a searchable list of all your apps. It also adds "Save to
Bosun" to other apps' share menus. Needs Android 10 or newer.

## Update the phone from this Mac

Ask Claude Code to "update my phone", type `/update-phone`, or run:

```bash
android/update-phone.sh
```

That builds the app and installs it over the old one. Sign-in, dock and hidden
apps are kept. Changes inside the hub itself come from the website, so they
only need a deploy.

### Over the internet

A phone set up as below looks for a new version about once a day, on Wi-Fi,
while it isn't in use. **More → Check for updates** does it right away. Publish
a version, after merging it, with:

```bash
android/publish-update.sh
```

That makes a public GitHub release. Android refuses any update that isn't
signed with this Mac's key, so back up `~/.android/debug.keystore` somewhere
private. Without it, a phone can only move to a new key by being set up again.

### Connect the phone (once)

1. Settings → About device → tap **Build number** seven times.
2. Settings → search "Developer options", then turn on **USB debugging**.
3. Plug the phone into this Mac, unlock it, and tap **Allow**.

For Wi-Fi instead, turn on **Wireless debugging** on the same network, tap
**Pair device with pairing code**, and run these with the addresses it shows:

```bash
. android/env.sh && adb pair PHONE_IP:PAIRING_PORT
```

```bash
. android/env.sh && adb connect PHONE_IP:PORT
```

Debugging gives an approved computer broad control of the phone, so turn it off
when you aren't updating. If your employer manages the phone, check with them
first. Their rules may block debugging, sideloading or changing the home app.

## Connect it to your account

The phone never shows a sign-in page. Setup connects it for you. To connect it
again, plug it in and tell Claude "connect my phone", or run:

```bash
. android/env.sh && node android/connect-phone.mjs
```

This Mac makes a one-time code with the private Supabase key in `.env.local`
and passes it over USB. The key never leaves the Mac. If Bosun has more than
one confirmed account, add `BOSUN_PHONE_EMAIL=` to `.env.local` to pick one.

Anyone who can unlock the phone can open Bosun, so **keep a screen lock on**.
If the phone is lost, erase it with Google's Find Hub, then ask Claude to end
Bosun's sessions in Supabase.

## Bosun-only mode

Only Bosun's own pages and Settings appear. The setup below turns this on by
itself and makes every other app vanish, including new ones. The phone has no
button to undo it. To allow an app or turn it off, plug the phone in and run:

```bash
android/manage-phone.sh
```

Pick what you want on the phone, then tap **Done** to lock it again. On a phone
without the setup below, Apps → **Turn on Bosun-only mode** just hides apps.

Texts and other apps' alerts don't show in this mode. Calls still ring, and
links from the Projects page open in the phone's browser. "Send to cloud" needs
a cloud app, so allow one if you want it.

## True lockdown

The easy way: run `android/package.sh`, unzip `android/build/Bosun-Phone-Setup.zip`
and double-click **Set Up Phone**. It walks through everything below.

For a phone **you own**. If an employer owns or manages it, stop here: only
their IT team should reset it or change its management.

Android itself stays, with calls and security updates. Bosun becomes the "device
owner": other apps can't be opened or notify you, and Home always
returns to Bosun. Calls, the browser, the file picker, the Play Store and the
web engine are never blocked, only left out of the app list.
Android may refuse to block a few other system apps.

1. **Back up.** The next steps erase photos, messages, files and two-factor
   codes. Move authenticator apps to another device first.
2. Remove your Google account in Settings → Passwords & accounts. Otherwise the
   phone can ask for the old account after the reset.
3. Factory reset the phone from Settings (search "erase all data").
4. During setup, join Wi-Fi but **skip every sign-in**. Set a screen lock.
5. Connect the phone to this Mac, as above.
6. Run this in a terminal and answer its question:

   ```bash
   android/lock-phone.sh
   ```

7. Connect Bosun to your account, as above. Nothing else needs installing.
8. Recommended: add a Google account in Settings. Android uses it to keep the
   web engine secure and to find the phone if it's lost.

To undo it: run `android/manage-phone.sh`, then on the phone tap Turn off
Bosun-only mode → Remove lockdown from this phone.
A factory reset also removes it. If a message says to contact your IT admin,
that's Android's standard wording. On this phone the admin is Bosun.

## Build tools

JDK 17 (`brew install openjdk@17`) and the Android SDK with platform 35, in
`~/Library/Android/sdk`. The app is signed with this Mac's debug key
(`~/.android/debug.keystore`). Keep a backup of it: updates signed with a
different key are refused until the app is uninstalled.

## Install

1. Deploy the hub first. The app shows the live site, set in
   `app/build.gradle.kts`.
2. Run `android/update-phone.sh`, as above.
3. Connect it to your account, as above.
4. Press Home and choose Bosun, or go to Settings and search "default home app".

To go back: Apps → Change home app, then pick the original launcher.
Uninstalling Bosun also restores it.

## Test against a local server

Debug builds only. `adb reverse` lets the emulator reach this Mac as localhost.

```bash
. android/env.sh && adb reverse tcp:3000 tcp:3000
```

```bash
cd android && . ./env.sh && ./gradlew installDebug -PbosunUrl=http://localhost:3000
```
