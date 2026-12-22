import { compareVersions } from "../../src/features/release-notes/lib/compare-versions.ts";
import { STABLE_VERSION } from "../../src/features/release-notes/lib/release-notes-schema.ts";

export function requireStableVersion(version) {
  if (!STABLE_VERSION.test(version ?? "")) throw new Error("A stable release version is required.");
  const parts = version.split(".").map(Number);
  if (!parts.every(Number.isSafeInteger)) throw new Error("Release version is too large.");
  return parts;
}

export function latestPublishedVersion(releases) {
  return releases
    .filter((release) => !release.draft && !release.prerelease && release.tag_name.startsWith("v"))
    .map((release) => release.tag_name.slice(1))
    .filter((version) => STABLE_VERSION.test(version))
    .sort(compareVersions)
    .at(-1) ?? null;
}

function raise([major, minor, patch], level) {
  if (level === "major") return `${major + 1}.0.0`;
  return level === "minor" ? `${major}.${minor + 1}.0` : `${major}.${minor}.${patch + 1}`;
}

export function selectReleaseVersion({ source, published, reserved, level }) {
  requireStableVersion(source);
  let version = source;
  if (published && compareVersions(source, published) <= 0) version = raise(requireStableVersion(published), level);
  while (reserved.includes(version)) version = raise(requireStableVersion(version), "patch");
  requireStableVersion(version);
  return version;
}
