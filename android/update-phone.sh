#!/bin/bash
# Builds the Bosun home screen app and installs it on the connected phone.
# Keeps the sign-in, dock and hidden apps. Never touches other apps or data.
set -euo pipefail
cd "$(dirname "$0")"
. ./env.sh

skip='^emulator-'
[ "${BOSUN_TEST_EMULATOR:-}" = 1 ] && skip='^$'
phones=$(adb devices | awk -v skip="$skip" 'NR > 1 && $2 == "device" && $1 !~ skip { print $1 }')
if [ -z "$phones" ]; then
  if adb devices | grep -q unauthorized; then
    echo "The phone is waiting for you to approve this Mac. Unlock it and tap Allow." >&2
  else
    echo "No phone found. Connect it as described in android/README.md." >&2
  fi
  exit 1
fi
if [ "$(echo "$phones" | wc -l)" -gt 1 ]; then
  echo "More than one phone is connected. Disconnect all but one:" >&2
  echo "$phones" >&2
  exit 1
fi

echo "Phone: $(adb -s "$phones" shell getprop ro.product.model | tr -d '\r')"
if [ -f Bosun.apk ]; then
  apk=Bosun.apk # Running from the setup package, which has the app ready built.
else
  ./gradlew assembleRelease --console=plain -q
  apk=app/build/outputs/apk/release/app-release.apk
fi
adb -s "$phones" install -r "$apk"
echo "Bosun is up to date on the phone."
