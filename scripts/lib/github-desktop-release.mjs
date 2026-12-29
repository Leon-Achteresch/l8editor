import { requireStableVersion } from "./desktop-release-version.mjs";

const WORKFLOW_AUTHOR = "github-actions[bot]";

export async function listReleases(api) {
  const releases = [];
  for (let page = 1; ; page += 1) {
    const batch = await api(`releases?per_page=100&page=${page}`) ?? [];
    releases.push(...batch);
    if (batch.length < 100) return releases;
  }
}

export async function checkReleaseSlot(api, { version, sha }) {
  requireStableVersion(version);
  if (!/^[a-f0-9]{40}$/.test(sha ?? "")) throw new Error("A release commit is required.");
  const tag = `v${version}`;
  if (await api(`git/ref/tags/${tag}`)) throw new Error(`${tag} already exists. Run all jobs again to pick a free version.`);
  const sameTag = (await listReleases(api)).filter((release) => release.tag_name === tag);
  if (sameTag.some((release) => !release.draft)) throw new Error(`${tag} is already published. Run all jobs again to pick a free version.`);
  if (sameTag.some((release) => release.author?.login !== WORKFLOW_AUTHOR)) throw new Error(`A draft made by hand already uses ${tag}. Delete or rename it first.`);
  return sameTag;
}

export async function prepareGitHubRelease(api, { version, sha, body }) {
  for (const leftover of await checkReleaseSlot(api, { version, sha })) await api(`releases/${leftover.id}`, { method: "DELETE" });
  const tag = `v${version}`;
  return api("releases", {
    method: "POST",
    body: { tag_name: tag, target_commitish: sha, name: `l8editor ${tag}`, body, draft: true, prerelease: false },
  });
}

export function checkUploadedAssets(expected, uploaded) {
  for (const { name, size, digest } of expected) {
    const asset = uploaded.find((candidate) => candidate.name === name);
    if (asset?.state !== "uploaded" || asset.size !== size || asset.digest !== digest) throw new Error(`The upload of ${name} is damaged.`);
  }
  if (uploaded.length !== expected.length) throw new Error("The draft contains files that were not tested.");
}
