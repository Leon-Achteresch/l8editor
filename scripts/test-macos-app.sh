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

default_app() { "$work/default-app" "$work/Probe.$1"; }
plist() { /usr/libexec/PlistBuddy -c "Print :$2" "$1/Contents/Info.plist"; }

install_app() {
  rm -rf "$app"
  ditto "$1" "$app"
  installed=$(plist "$app" CFBundleShortVersionString)
  [ "$installed" = "$2" ] || { echo "Expected version $2, found $installed." >&2; exit 1; }
}

start_app() {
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
  for _ in $(seq 20); do kill -0 "$pid" 2>/dev/null || break; sleep 1; done
  kill -9 "$pid" 2>/dev/null || true
  pid=''
}

swiftc -o "$work/window-visible" scripts/macos-window-visible.swift
swiftc -o "$work/default-app" scripts/macos-default-app.swift
for type in ecproj l8pack; do echo probe > "$work/Probe.$type"; done
mkdir "$work/image"
hdiutil attach "$image" -nobrowse -readonly -mountpoint "$work/image" -quiet
bundle=$(find "$work/image" -maxdepth 1 -name '*.app')
app="/Applications/$(basename "$bundle")"

install_app "$previous" "$(plist "$previous" CFBundleShortVersionString)"
binary="$app/Contents/MacOS/$(plist "$app" CFBundleExecutable)"
start_app
for type in ecproj l8pack; do echo "Version $installed: .$type opens with '$(default_app $type)'."; done
install_app "$bundle" "$version"
hdiutil detach "$work/image" -quiet
codesign --verify --deep --strict "$app"

binary="$app/Contents/MacOS/$(plist "$app" CFBundleExecutable)"
bun scripts/acceptance-smoke.mjs "$binary" "$version"

start_app
for type in ecproj l8pack; do
  linked=$(default_app $type)
  [ "$linked" = "$app" ] || { echo ".$type opens with '$linked' after the installation." >&2; exit 1; }
done
bun scripts/qa/double-click.mjs "$binary"

rm -rf "$app"
[ ! -e "$app" ]
for type in ecproj l8pack; do
  for _ in $(seq 30); do
    linked=$(default_app $type)
    if [ "$linked" != "$app" ]; then break; fi
    sleep 1
  done
  [ "$linked" != "$app" ] || { echo ".$type still opens with the removed app." >&2; exit 1; }
done
echo "$(basename "$image"): installed, upgraded, linked, started and removed."
