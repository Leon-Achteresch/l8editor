import { compareVersions } from "../../src/features/release-notes/lib/compare-versions.ts";
import { requireStableVersion } from "./desktop-release-version.mjs";

const HOMEPAGE = "https://github.com/Leon-Achteresch/l8editor";
const APP_ID = "com.leon.l8editor";
const WINGET_ID = "LeonAchteresch.l8editor";
const WINGET_SCHEMA = "1.9.0";
const FLATPAK_RUNTIME = "51";
const UPDATER_MARKER = "managed-by-package-manager";
const SUMMARY = "Motion design and video editor";

function releaseAsset(release, name) {
  const asset = release.assets.find((candidate) => candidate.name === name);
  const hash = asset?.digest?.match(/^sha256:([a-f0-9]{64})$/)?.[1];
  if (!hash) throw new Error(`Release asset without SHA-256 digest: ${name}`);
  return { hash, url: `${HOMEPAGE}/releases/download/${release.tagName}/${name}` };
}

function winget(version, setup) {
  const header = (type) => `# yaml-language-server: $schema=https://aka.ms/winget-manifest.${type}.${WINGET_SCHEMA}.schema.json\n\nPackageIdentifier: ${WINGET_ID}\nPackageVersion: ${version}\n`;
  const footer = (type) => `ManifestType: ${type}\nManifestVersion: ${WINGET_SCHEMA}\n`;
  return {
    [`packaging/winget/${WINGET_ID}.yaml`]: `${header("version")}DefaultLocale: en-US\n${footer("version")}`,
    [`packaging/winget/${WINGET_ID}.installer.yaml`]: `${header("installer")}InstallerType: nullsoft
Scope: user
UpgradeBehavior: install
ProductCode: l8editor
Installers:
- Architecture: x64
  InstallerUrl: ${setup.url}
  InstallerSha256: ${setup.hash.toUpperCase()}
${footer("installer")}`,
    [`packaging/winget/${WINGET_ID}.locale.en-US.yaml`]: `${header("defaultLocale")}PackageLocale: en-US
Publisher: Leon Achteresch
PublisherUrl: https://github.com/Leon-Achteresch
PublisherSupportUrl: ${HOMEPAGE}/issues
PackageName: l8editor
PackageUrl: ${HOMEPAGE}
License: Apache-2.0
LicenseUrl: ${HOMEPAGE}/blob/main/LICENSE
ShortDescription: ${SUMMARY}
Tags:
- animation
- motion-graphics
- open-source
- video-editor
ReleaseNotesUrl: ${HOMEPAGE}/releases/tag/v${version}
${footer("defaultLocale")}`,
  };
}

function scoop(version, setup) {
  const manifest = {
    version,
    description: SUMMARY,
    homepage: HOMEPAGE,
    license: "Apache-2.0",
    notes: "l8editor needs the Microsoft Edge WebView2 runtime. Windows 11 already includes it.",
    architecture: { "64bit": { url: `${setup.url}#/dl.7z`, hash: setup.hash } },
    pre_install: [
      "Remove-Item \"$dir\\`$PLUGINSDIR\", \"$dir\\uninstall.exe*\" -Force -Recurse -ErrorAction SilentlyContinue",
      `New-Item "$dir\\${UPDATER_MARKER}" -ItemType File -Force | Out-Null`,
    ],
    bin: "l8editor.exe",
    shortcuts: [["l8editor.exe", "l8editor"]],
    checkver: "github",
    autoupdate: { architecture: { "64bit": { url: `${HOMEPAGE}/releases/download/v$version/l8editor_$version_x64-setup.exe#/dl.7z` } } },
  };
  return { "packaging/scoop/l8editor.json": `${JSON.stringify(manifest, null, 4)}\n` };
}

function homebrew(version, arm, intel) {
  return {
    "Casks/l8editor.rb": `cask "l8editor" do
  arch arm: "aarch64", intel: "x64"

  version "${version}"
  sha256 arm:   "${arm.hash}",
         intel: "${intel.hash}"

  url "${HOMEPAGE}/releases/download/v#{version}/l8editor_#{version}_#{arch}.dmg"
  name "l8editor"
  desc "${SUMMARY}"
  homepage "${HOMEPAGE}"

  livecheck do
    url :url
    strategy :github_latest
  end

  auto_updates true
  depends_on :macos

  app "l8editor.app"

  zap trash: [
    "~/Library/Caches/${APP_ID}",
    "~/Library/Preferences/${APP_ID}.plist",
    "~/Library/Saved Application State/${APP_ID}.savedState",
    "~/Library/WebKit/${APP_ID}",
  ]
end
`,
  };
}

function aur(version, deb) {
  const depends = ["gtk3", "webkit2gtk-4.1"];
  const source = deb.url.replaceAll(version, "${pkgver}");
  return {
    "packaging/aur/PKGBUILD": `pkgname=l8editor-bin
pkgver=${version}
pkgrel=1
pkgdesc='${SUMMARY}'
arch=('x86_64')
url='${HOMEPAGE}'
license=('Apache-2.0')
depends=(${depends.map((name) => `'${name}'`).join(" ")})
provides=('l8editor')
conflicts=('l8editor')
options=('!strip' '!debug')
source=("${source}")
sha256sums=('${deb.hash}')

package() {
  bsdtar -xf data.tar.* -C "$pkgdir"
  install -d "$pkgdir/usr/lib/l8editor"
  mv "$pkgdir/usr/bin/l8editor" "$pkgdir/usr/lib/l8editor/l8editor"
  ln -s /usr/lib/l8editor/l8editor "$pkgdir/usr/bin/l8editor"
  touch "$pkgdir/usr/lib/l8editor/${UPDATER_MARKER}"
}
`,
    "packaging/aur/.SRCINFO": `pkgbase = l8editor-bin
\tpkgdesc = ${SUMMARY}
\tpkgver = ${version}
\tpkgrel = 1
\turl = ${HOMEPAGE}
\tarch = x86_64
\tlicense = Apache-2.0
${depends.map((name) => `\tdepends = ${name}\n`).join("")}\tprovides = l8editor
\tconflicts = l8editor
\toptions = !strip
\toptions = !debug
\tsource = ${deb.url}
\tsha256sums = ${deb.hash}

pkgname = l8editor-bin
`,
  };
}

function flatpak(deb) {
  return {
    [`packaging/flatpak/${APP_ID}.yml`]: `id: ${APP_ID}
runtime: org.gnome.Platform
runtime-version: '${FLATPAK_RUNTIME}'
sdk: org.gnome.Sdk
command: l8editor
finish-args:
  - --share=ipc
  - --share=network
  - --socket=wayland
  - --socket=fallback-x11
  - --socket=pulseaudio
  - --device=dri
  - --filesystem=home
  - --talk-name=org.freedesktop.secrets
modules:
  - name: l8editor
    buildsystem: simple
    build-commands:
      - ar x l8editor.deb
      - tar -xf data.tar.gz
      - install -Dm755 usr/bin/l8editor /app/lib/l8editor/l8editor
      - touch /app/lib/l8editor/${UPDATER_MARKER}
      - install -d /app/bin
      - ln -s /app/lib/l8editor/l8editor /app/bin/l8editor
      - install -Dm644 usr/share/icons/hicolor/128x128/apps/l8editor.png /app/share/icons/hicolor/128x128/apps/${APP_ID}.png
      - install -Dm644 usr/share/applications/l8editor.desktop /app/share/applications/${APP_ID}.desktop
      - desktop-file-edit --set-icon=${APP_ID} --add-category=AudioVideo --add-category=Video /app/share/applications/${APP_ID}.desktop
    sources:
      - type: file
        url: ${deb.url}
        sha256: ${deb.hash}
        dest-filename: l8editor.deb
`,
  };
}

export function recordsNewerRelease(scoopManifest, version) {
  return compareVersions(JSON.parse(scoopManifest).version, version) > 0;
}

export function packagingFiles(release) {
  if (release.isDraft || release.isPrerelease) throw new Error("Packages need a published stable release.");
  const version = release.tagName.replace(/^v/, "");
  requireStableVersion(version);
  const setup = releaseAsset(release, `l8editor_${version}_x64-setup.exe`);
  const deb = releaseAsset(release, `l8editor_${version}_amd64.deb`);
  const arm = releaseAsset(release, `l8editor_${version}_aarch64.dmg`);
  const intel = releaseAsset(release, `l8editor_${version}_x64.dmg`);
  return { ...winget(version, setup), ...scoop(version, setup), ...homebrew(version, arm, intel), ...aur(version, deb), ...flatpak(deb) };
}
