// A retry may reuse only an unpublished draft attached to the exact same commit.
export async function prepareGitHubRelease({ repository, token, version, sha }, fetcher = fetch) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(repository ?? "") || !token || !/^[a-f0-9]{40}$/.test(sha ?? "")) {
    throw new Error("GITHUB_REPOSITORY, GH_TOKEN and GITHUB_SHA are required.");
  }
  if (!/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(version ?? "")) {
    throw new Error("A stable application version is required.");
  }
  const tag = `v${version}`;
  async function api(path, body) {
    const response = await fetcher(`https://api.github.com/repos/${repository}/${path}`, {
      method: body ? "POST" : "GET",
      headers: {
        Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28", "Content-Type": "application/json",
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    if (response.status === 404 && !body) return null;
    if (!response.ok) throw new Error(`GitHub release request failed (${response.status}): ${path}`);
    return response.json();
  }
  const ref = await api(`git/ref/tags/${tag}`);
  let taggedObject = ref?.object;
  while (taggedObject?.type === "tag") {
    taggedObject = (await api(`git/tags/${taggedObject.sha}`))?.object;
  }
  if (ref && (taggedObject?.type !== "commit" || taggedObject.sha !== sha)) {
    throw new Error(`${tag} belongs to another commit. Increase the application version before pushing to main.`);
  }
  const release = await api(`releases/tags/${tag}`);
  if (release && (!release.draft || release.prerelease || release.target_commitish !== sha)) {
    throw new Error(`${tag} is already published or belongs to another commit. Increase the application version.`);
  }
  if (!ref) await api("git/refs", { ref: `refs/tags/${tag}`, sha });
  return release ?? api("releases", {
    tag_name: tag, target_commitish: sha, name: `L8 Editor ${tag}`,
    draft: true, prerelease: false, generate_release_notes: true,
  });
}
