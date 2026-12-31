#!/bin/bash
# Makes Bosun the device owner of a freshly reset phone, so Bosun-only mode can
# truly block other apps. Read "True lockdown" in README.md first.
# This script never erases anything. The reset is done by hand, on the phone.
set -euo pipefail
cd "$(dirname "$0")"
. ./env.sh

skip='^emulator-'
[ "${BOSUN_TEST_EMULATOR:-}" = 1 ] && skip='^$'
phones=$(adb devices | awk -v skip="$skip" 'NR > 1 && $2 == "device" && $1 !~ skip { print $1 }')
if [ "$(echo "$phones" | grep -c .)" -ne 1 ]; then
  echo "Connect exactly one phone, as described in android/README.md." >&2
  exit 1
fi
# Without </dev/null, adb would swallow the typed confirmation below.
phone() { adb -s "$phones" shell "$@" < /dev/null | tr -d '\r'; }

owners=$(phone dpm list-owners) || true
if echo "$owners" | grep -q "app.bosun.launcher"; then
  echo "Lockdown is already set up on this phone."
  exit 0
fi
if ! echo "$owners" | grep -qi "no owners"; then
  echo "Stopped: this phone is managed by an organization, or that couldn't be ruled out:" >&2
  echo "$owners" >&2
  echo "Only that organization's IT team should change it." >&2
  exit 1
fi
accounts=$(phone dumpsys account) || true # Read it all before grep -q.
if ! grep -q "Accounts: 0" <<< "$accounts"; then
  echo "Stopped: this phone still has accounts signed in. Android only allows" >&2
  echo "lockdown right after a factory reset, before any account is added." >&2
  exit 1
fi

echo "Phone: $(phone getprop ro.product.model)"
echo "Every app except Bosun and Settings will vanish from this phone."
echo "Undoing it takes this Mac (android/manage-phone.sh) or another factory reset."
read -r -p "Type MY PHONE to confirm that you own it, not your employer: " answer
[ "$(tr "[:lower:]" "[:upper:]" <<< "$answer")" = "MY PHONE" ] || { echo "Cancelled. Nothing changed."; exit 1; }

./update-phone.sh
phone dpm set-device-owner app.bosun.launcher/.OwnerReceiver
phone dpm list-owners | grep -q "app.bosun.launcher" || { echo "Setup failed." >&2; exit 1; }
phone cmd package set-home-activity app.bosun.launcher/.HomeActivity
phone input keyevent HOME
echo "Done. The phone now only opens Bosun."
