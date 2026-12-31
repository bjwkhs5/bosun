#!/bin/bash
# Shows Bosun's lockdown controls on the connected phone: allow another app,
# turn Bosun-only mode off, or remove it. The phone itself doesn't offer these.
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
adb -s "$phones" shell am start -n app.bosun.launcher/.ManageActivity > /dev/null
echo "The controls are open on the phone. Tap Done when finished: it locks again."
