#!/bin/bash
# Builds Bosun-Phone-Setup.zip: the app plus everything needed to set up a phone.
set -euo pipefail
cd "$(dirname "$0")"
. ./env.sh
./gradlew assembleRelease --console=plain -q
out=build/Bosun-Phone-Setup
rm -rf "$out" "$out.zip"
mkdir -p "$out"
cp "Set Up Phone.command" lock-phone.sh manage-phone.sh update-phone.sh env.sh "$out/"
cp connect-phone.mjs "$out/"
# Connecting needs this project's private settings, which stay here.
printf 'export BOSUN_PROJECT=%q\n' "$(cd .. && pwd)" >> "$out/env.sh"
cp README.md "$out/Guide.md"
cp app/build/outputs/apk/release/app-release.apk "$out/Bosun.apk"
(cd build && zip -qr Bosun-Phone-Setup.zip Bosun-Phone-Setup)
echo "Made android/$out.zip"
