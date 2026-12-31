#!/bin/bash
# Publishes the home screen app as a GitHub release. Locked phones install it by
# themselves within about a day, or right away with More, Check for updates.
# This is public and reaches the phone, so test on the emulator first.
set -euo pipefail
cd "$(dirname "$0")"
. ./env.sh

git fetch -q origin main
[ -z "$(git status --porcelain -- .)" ] || { echo "Stopped: android/ has unsaved changes." >&2; exit 1; }
git diff --quiet HEAD origin/main -- . ||
  { echo "Stopped: this isn't what's on main. Merge it first." >&2; exit 1; }

./gradlew lintRelease assembleRelease --console=plain -q
built=app/build/outputs/apk/release
version=$(sed -nE 's/.*"versionCode": *([0-9]+).*/\1/p' "$built/output-metadata.json")
[ -n "$version" ] || { echo "Stopped: couldn't read the version." >&2; exit 1; }
out=build/update
mkdir -p "$out"
cp "$built/app-release.apk" "$out/Bosun.apk"
echo "{\"versionCode\": $version}" > "$out/version.json"

gh release create "phone-$version" "$out/Bosun.apk" "$out/version.json" --latest \
  --target "$(git rev-parse origin/main)" --title "Bosun for Android $version" \
  --notes "Home screen app update. Installed automatically by phones set up with Bosun."
echo "Published version $version."
