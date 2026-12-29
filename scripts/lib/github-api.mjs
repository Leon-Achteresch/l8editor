const API_VERSION = "2022-11-28";

export function githubApi({ repository, token }, fetcher = fetch) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(repository ?? "") || !token) throw new Error("GITHUB_REPOSITORY and GH_TOKEN are required.");
  return async function api(path, { method = "GET", body } = {}) {
    const response = await fetcher(`https://api.github.com/repos/${repository}/${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": API_VERSION, "Content-Type": "application/json",
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    if (response.status === 404 && method === "GET") return null;
    if (!response.ok) throw new Error(`GitHub request failed (${response.status}): ${method} ${path}`);
    return response.status === 204 ? null : response.json();
  };
}
