#!/bin/bash
# Double-click on the Mac to turn a phone you own into a Bosun-only phone.
# Guides the reset, then installs Bosun and sets up lockdown. It never erases
# anything itself, and is safe to close and run again at any point.
set -euo pipefail
cd "$(dirname "$0")"
. ./env.sh

skip='^emulator-'
[ "${BOSUN_TEST_EMULATOR:-}" = 1 ] && skip='^$'

say() { printf '\n%s\n' "$*"; }
stop() { say "Stopped: $*"; exit 1; }
phone_id() { adb devices | awk -v skip="$skip" 'NR > 1 && $2 == "device" && $1 !~ skip { print $1; exit }'; }
phone() { adb -s "$id" shell "$@" < /dev/null 2>/dev/null | tr -d '\r'; }
wait_for_phone() {
  until id=$(phone_id) && [ -n "$id" ] && [ "$(phone getprop sys.boot_completed)" = 1 ]; do
    sleep "${BOSUN_POLL_SECONDS:-3}"
  done
}
# Read it all first: grep -q on a live pipe can fail on long output.
no_accounts() { local all; all=$(phone dumpsys account) && grep -q "Accounts: 0" <<< "$all"; }

say "BOSUN PHONE SETUP"
command -v adb > /dev/null || stop "the Android tools are missing. Ask Claude to reinstall them."
command -v node > /dev/null || stop "Node is missing on this Mac. Ask Claude to reinstall it."

if [ "${BOSUN_SKIP_LIVE_CHECK:-}" != 1 ]; then
  # The hub must be live and able to sign this phone in before anything is erased.
  node connect-phone.mjs --check || stop "your phone has not been changed."
fi

say "Step 1 of 4: Connect the phone
  - Settings, About device: tap Build number seven times.
  - Search Settings for USB debugging and turn it on.
  - Plug the phone into this Mac, unlock it and tap Allow.
Waiting for the phone..."
wait_for_phone
echo "Found: $(phone getprop ro.product.model)"

owners=$(phone dpm list-owners) || true
if echo "$owners" | grep -q "app.bosun.launcher"; then
  say "This phone is already set up. Installing the latest Bosun instead."
  exec ./update-phone.sh
fi
echo "$owners" | grep -qi "no owners" ||
  stop "an organization manages this phone, or that couldn't be ruled out. Its IT team has to handle this. Nothing was changed."

if no_accounts; then
  say "Steps 2 and 3: skipped. This phone has no accounts signed in, so it doesn't need a reset."
else
  say "Trying Bosun on the phone before anything is erased..."
  # Without </dev/null, adb would swallow the typed answers below.
  ./update-phone.sh < /dev/null
  node connect-phone.mjs < /dev/null || stop "Bosun couldn't connect, so don't reset the phone yet. Tell Claude what it says above."
  say "Look at the phone. It should show your hub, with no sign-in page."
  read -r -p "Type IT WORKS if it does: " answer
  [ "$(tr "[:lower:]" "[:upper:]" <<< "$answer")" = "IT WORKS" ] || stop "nothing was erased. Tell Claude what the phone shows."

  say "Step 2 of 4: Back up
The reset ERASES everything on this phone: photos, messages, files and apps.
Before you go on:
  - Copy your photos and files somewhere else, and open one to check it.
  - Move two-factor codes to another device, and test one.
  - Write down your Google password, in case the phone asks for it."
  read -r -p "Type BACKED UP when all of that is done: " answer
  [ "$(tr "[:lower:]" "[:upper:]" <<< "$answer")" = "BACKED UP" ] || stop "nothing was changed. Run this again when you're ready."

  say "Step 3 of 4: Reset the phone (you do this part, on the phone)
  a. Settings, Passwords & accounts: remove your Google account.
  b. Search Settings for 'erase all data' and confirm. The phone restarts.
  c. Set it up again: join Wi-Fi, but SKIP every sign-in and copy step.
  d. Set a screen lock.
  e. Turn on USB debugging again, plug it in and tap Allow.
Leave this window open. It carries on by itself once the phone is ready."
  until wait_for_phone; no_accounts; do sleep "${BOSUN_POLL_SECONDS:-3}"; done
fi

say "Step 4 of 4: Install Bosun and lock the phone to it"
./lock-phone.sh
node connect-phone.mjs || say "Bosun is installed but not connected yet. Tell Claude: connect my phone."

say "FINISHED. On the phone:
  1. Press Home. Your hub is already open, and nothing else shows.
  2. Recommended: More, Settings, add a Google account. Android uses it to
     keep Bosun's web engine secure and to find the phone if it's lost.
  3. Unplug it and turn USB debugging off.
To change the phone later, just tell Claude what you want."
