import { releasePlainText } from "./release-notes.mjs";

const PLATFORM_ASSETS = [
  [["darwin-aarch64", "darwin-aarch64-app"], () => "l8editor_aarch64.app.tar.gz"],
  [["darwin-x86_64", "darwin-x86_64-app"], () => "l8editor_x64.app.tar.gz"],
  [["linux-x86_64", "linux-x86_64-appimage"], (version) => `l8editor_${version}_amd64.AppImage`],
  [["linux-x86_64-deb"], (version) => `l8editor_${version}_amd64.deb`],
  [["linux-x86_64-rpm"], (version) => `l8editor-${version}-1.x86_64.rpm`],
  [["windows-x86_64", "windows-x86_64-nsis"], (version) => `l8editor_${version}_x64-setup.exe`],
  [["windows-x86_64-msi"], (version) => `l8editor_${version}_x64_en-US.msi`],
];
const MANUAL_INSTALLERS = [(version) => `l8editor_${version}_aarch64.dmg`, (version) => `l8editor_${version}_x64.dmg`];

export const UPDATE_PLATFORMS = PLATFORM_ASSETS.flatMap(([platforms]) => platforms);

export function expectedInstallers(version) {
  return [...PLATFORM_ASSETS.map(([, name]) => name(version)), ...MANUAL_INSTALLERS.map((name) => name(version))].sort();
}

export function checkInstallers(version, files) {
  const signed = PLATFORM_ASSETS.map(([, name]) => `${name(version)}.sig`);
  const expected = [...expectedInstallers(version), ...signed].sort();
  const missing = expected.filter((name) => !files.includes(name));
  const unexpected = files.filter((name) => !expected.includes(name));
  if (missing.length) throw new Error(`The release is incomplete: ${missing.join(", ")}`);
  if (unexpected.length) throw new Error(`The release contains unknown files: ${unexpected.join(", ")}`);
}

export function updateManifest({ repository, version, signatures, history, publishedAt }) {
  const platforms = Object.fromEntries(PLATFORM_ASSETS.flatMap(([keys, name]) => {
    const asset = name(version);
    const signature = signatures[asset]?.trim();
    if (!signature) throw new Error(`Missing signature: ${asset}`);
    return keys.map((key) => [key, { signature, url: `https://github.com/${repository}/releases/download/v${version}/${asset}` }]);
  }));
  const release = history.find((entry) => entry.version === version);
  if (!release) throw new Error(`Missing release notes: ${version}`);
  return { version, notes: releasePlainText(release, "de"), pub_date: publishedAt, platforms, releaseNotes: history };
}
