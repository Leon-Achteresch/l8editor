import { compareVersions } from "../../src/features/release-notes/lib/compare-versions.ts";
import { latestPublishedVersion } from "./desktop-release-version.mjs";
import { checkReleaseSlot, checkUploadedAssets, listReleases, prepareGitHubRelease } from "./github-desktop-release.mjs";

async function newerRelease(api, { sha, expected }) {
  const releases = await listReleases(api);
  const newest = latestPublishedVersion(releases);
  if (newest === expected) return null;
  const comparison = newest && await api(`compare/${sha}...v${newest}`);
  if (["ahead", "identical"].includes(comparison?.status) && compareVersions(newest, expected ?? "0.0.0") > 0) {
    return { version: newest, assets: releases.find((release) => release.tag_name === `v${newest}`)?.assets ?? [] };
  }
  throw new Error(`The newest release changed from ${expected ?? "none"} to ${newest ?? "none"} and does not contain this commit. Run all jobs again.`);
}

function sameFiles(expected, uploaded) {
  try {
    checkUploadedAssets(expected, uploaded);
    return true;
  } catch {
    return false;
  }
}

export async function publishRelease({ api, upload, release, body, sha, expected, rehearsal }) {
  const { tagName: tag, assets } = release;
  const version = tag.slice(1);
  const newer = await newerRelease(api, { sha, expected });
  if (newer?.version === version && sameFiles(assets, newer.assets)) return { published: !rehearsal, message: `${tag} is already published with exactly these files.` };
  if (newer) return { published: false, message: `Nothing published: v${newer.version} already contains this commit.` };
  if (rehearsal) {
    await checkReleaseSlot(api, { version, sha });
    return { published: false, message: `Rehearsal: ${tag} is free and ${assets.length} files are ready. Nothing was published.` };
  }
  const draft = await prepareGitHubRelease(api, { version, sha, body });
  if (!Number.isSafeInteger(draft?.id)) throw new Error("GitHub returned an invalid release ID.");
  try {
    await upload(tag, assets.map(({ name }) => name));
    checkUploadedAssets(assets, (await api(`releases/${draft.id}/assets?per_page=100`)) ?? []);
  } catch (error) {
    await api(`releases/${draft.id}`, { method: "DELETE" }).catch(() => console.warn("::warning::The unfinished draft could not be removed. The next run replaces it."));
    throw error;
  }
  try {
    await api(`releases/${draft.id}`, { method: "PATCH", body: { draft: false, make_latest: "true" } });
  } catch (error) {
    const current = await api(`releases/${draft.id}`).catch(() => null);
    if (current?.draft !== false) throw error;
  }
  return { published: true, message: `Published ${tag}.` };
}
