import { z } from "zod";
import { githubReleaseSchema, updateManifestSchema } from "./desktop_release";

function githubConfig() {
  const repository = z.string().regex(/^[\w.-]+\/[\w.-]+$/).parse(process.env.DESKTOP_GITHUB_REPOSITORY);
  const token = z.string().min(1).parse(process.env.DESKTOP_GITHUB_TOKEN);
  return { repository, token };
}

async function githubRequest(path: string, accept = "application/vnd.github+json", redirect: RequestRedirect = "follow") {
  const { repository, token } = githubConfig();
  return fetch(`https://api.github.com/repos/${repository}/${path}`, {
    headers: { Authorization: `Bearer ${token}`, Accept: accept, "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "L8Editor-Updater" },
    redirect,
  });
}

export async function readDesktopRelease(version?: string) {
  const repositoryResponse = await githubRequest("");
  if (!repositoryResponse.ok || !z.object({ private: z.literal(true) }).safeParse(await repositoryResponse.json()).success) {
    throw new Error("A private release repository is required");
  }
  const response = await githubRequest(version ? `releases/tags/v${version}` : "releases/latest");
  if (response.status === 404) return null;
  if (!response.ok) throw new Error("Release service unavailable");
  const release = githubReleaseSchema.parse(await response.json());
  const manifestAsset = release.assets.find((asset) => asset.name === "latest.json");
  if (!manifestAsset) throw new Error("Release manifest missing");
  const manifestResponse = await githubRequest(`releases/assets/${manifestAsset.id}`, "application/octet-stream");
  if (!manifestResponse.ok) throw new Error("Release manifest unavailable");
  const manifest = updateManifestSchema.parse(await manifestResponse.json());
  return { repository: githubConfig().repository, release, manifest };
}

export async function desktopAssetLocation(assetId: number) {
  const response = await githubRequest(`releases/assets/${assetId}`, "application/octet-stream", "manual");
  const location = response.headers.get("location");
  if (![301, 302, 307, 308].includes(response.status) || !location) throw new Error("Download unavailable");
  const url = new URL(location);
  if (url.protocol !== "https:" || !["release-assets.githubusercontent.com", "objects.githubusercontent.com"].includes(url.hostname) || url.username || url.password) {
    throw new Error("Invalid artifact location");
  }
  return url.href;
}
