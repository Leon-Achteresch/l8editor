#!/usr/bin/env bash
set -euo pipefail

[ -n "${GITHUB_ACTIONS:-}" ] || { echo 'This test installs and removes l8editor. Run it only on a disposable CI machine.' >&2; exit 1; }
image=$1
previous=$2
version=$(bun -p 'require("./package.json").version')
work=$(mktemp -d)
pid=''

cleanup() {
  if [ -n "$pid" ]; then kill "$pid" 2>/dev/null || true; fi
  hdiutil detach "$work/image" -quiet 2>/dev/null || true
}
trap cleanup EXIT

plist() { /usr/libexec/PlistBuddy -c "Print :$2" "$1/Contents/Info.plist"; }

install_app() {
  rm -rf "$app"
  ditto "$1" "$app"
  installed=$(plist "$app" CFBundleShortVersionString)
  [ "$installed" = "$2" ] || { echo "Expected version $2, found $installed." >&2; exit 1; }
}

mkdir "$work/image"
hdiutil attach "$image" -nobrowse -readonly -mountpoint "$work/image" -quiet
bundle=$(find "$work/image" -maxdepth 1 -name '*.app')
app="/Applications/$(basename "$bundle")"

install_app "$previous" 0.0.1
install_app "$bundle" "$version"
hdiutil detach "$work/image" -quiet
codesign --verify --deep --strict "$app"

binary="$app/Contents/MacOS/$(plist "$app" CFBundleExecutable)"
bun scripts/acceptance-smoke.mjs "$binary" "$version"

swiftc -o "$work/window-visible" scripts/macos-window-visible.swift
open "$app"
for _ in $(seq 60); do
  pid=$(pgrep -f "^$binary" | head -n 1 || true)
  if [ -n "$pid" ] && "$work/window-visible" "$pid"; then break; fi
  sleep 1
done
[ -n "$pid" ] && "$work/window-visible" "$pid" || { echo 'The installed app did not show a window.' >&2; exit 1; }
sleep 5
kill -0 "$pid" || { echo 'The installed app exited after start.' >&2; exit 1; }
kill "$pid"
pid=''

rm -rf "$app"
[ ! -e "$app" ]
echo "$(basename "$image"): installed, upgraded, started and removed."
