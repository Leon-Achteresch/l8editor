#!/usr/bin/env bash
set -euo pipefail

[ -n "${GITHUB_ACTIONS:-}" ] || { echo 'This test installs and removes l8editor. Run it only on a disposable CI machine.' >&2; exit 1; }
installers=$1
previous=$2
bun=$(command -v bun)

in_container() {
  docker run --rm --env GITHUB_ACTIONS --env TAURI_CONFIG_FILE --volume "$PWD:/work" --volume "$bun:/usr/local/bin/bun:ro" --workdir /work "$@"
}

in_container ubuntu:24.04 bash scripts/test-linux-package.sh "$installers"/*.deb "$previous"/*.deb
in_container fedora:43 bash scripts/test-linux-package.sh "$installers"/*.rpm "$previous"/*.rpm

sudo apt-get install -yq xvfb xdotool dbus-x11
chmod +x "$installers"/*.AppImage
bash scripts/test-linux-package.sh "$installers"/*.AppImage
