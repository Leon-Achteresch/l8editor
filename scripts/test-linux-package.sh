#!/usr/bin/env bash
set -euo pipefail

[ -n "${GITHUB_ACTIONS:-}" ] || { echo 'This test installs and removes l8editor. Run it only on a disposable CI machine.' >&2; exit 1; }
package=$(realpath "$1")
previous=${2:+$(realpath "$2")}
version=$(bun -p 'require("./package.json").version')

case $package in
  *.deb)
    export DEBIAN_FRONTEND=noninteractive
    name=$(dpkg-deb -f "$package" Package)
    apt-get update -q
    install_package() { apt-get install -yq "$1"; }
    remove_package() { apt-get remove -yq "$name"; }
    installed_version() { dpkg-query -W -f '${Version}' "$name"; }
    list_files() { dpkg-query -L "$name"; }
    install_tools() { apt-get install -yq xvfb xdotool dbus-x11; }
    ;;
  *.rpm)
    name=$(rpm -qp --qf '%{NAME}' "$package")
    install_package() { dnf install -yq "$1"; }
    remove_package() { dnf remove -yq "$name"; }
    installed_version() { rpm -q --qf '%{VERSION}' "$name"; }
    list_files() { rpm -ql "$name"; }
    install_tools() { dnf install -yq xorg-x11-server-Xvfb xdotool dbus-x11; }
    ;;
  *.AppImage)
    export APPIMAGE_EXTRACT_AND_RUN=1
    binary=$package
    ;;
esac

if [ -z "${binary:-}" ]; then
  install_package "$previous"
  [ "$(installed_version)" = 0.0.1 ] || { echo "Older version is registered as $(installed_version)." >&2; exit 1; }
  install_package "$package"
  [ "$(installed_version)" = "$version" ] || { echo "Expected version $version, found $(installed_version)." >&2; exit 1; }
  binary=$(list_files | grep '^/usr/bin/')
  if ldd "$binary" | grep 'not found'; then echo 'The package misses dependencies.' >&2; exit 1; fi
fi

bun scripts/acceptance-smoke.mjs "$binary" "$version"
if [ -n "${name:-}" ]; then install_tools; fi

export binary
dbus-run-session -- xvfb-run -a bash -euo pipefail -c '
  "$binary" & pid=$!
  trap "kill $pid 2>/dev/null || true" EXIT
  for _ in $(seq 60); do
    kill -0 $pid || { echo "The installed app exited during startup." >&2; exit 1; }
    if xdotool search --onlyvisible --name "^l8editor$" >/dev/null 2>&1; then
      sleep 5
      kill -0 $pid
      exit 0
    fi
    sleep 1
  done
  echo "The installed app did not show a window." >&2
  exit 1
'

if [ -n "${name:-}" ]; then
  remove_package
  [ ! -e "$binary" ] || { echo "$name left the application behind." >&2; exit 1; }
fi
echo "$(basename "$package"): installed, upgraded, started and removed."
