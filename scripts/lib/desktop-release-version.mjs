const STABLE_VERSION = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

export function requireStableVersion(version) {
  if (!STABLE_VERSION.test(version ?? "")) throw new Error("A stable release version is required.");
  const parts = version.split(".").map(Number);
  if (!parts.every(Number.isSafeInteger)) throw new Error("Release version is too large.");
  return parts;
}

export function selectReleaseVersion(minimumVersion, sha, releases) {
  requireStableVersion(minimumVersion);
  if (!/^[a-f0-9]{40}$/.test(sha ?? "")) throw new Error("A release commit is required.");
  const stable = releases.filter((release) => /^v\d+\.\d+\.\d+$/.test(release.tag_name));
  if (stable.some((release) => !release.draft && !release.prerelease && release.target_commitish === sha)) {
    throw new Error("A release for this commit is already published.");
  }
  const retry = stable.find((release) => release.draft && !release.prerelease && release.target_commitish === sha);
  if (retry) return retry.tag_name.slice(1);
  let version = minimumVersion;
  for (const release of stable) {
    const candidate = release.tag_name.slice(1);
    const left = requireStableVersion(candidate);
    const right = requireStableVersion(version);
    const difference = left.map((part, index) => part - right[index]).find((part) => part !== 0) ?? 0;
    if (difference >= 0) version = `${left[0]}.${left[1]}.${left[2] + 1}`;
  }
  requireStableVersion(version);
  return version;
}
