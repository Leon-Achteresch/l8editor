import { httpAction } from "./_generated/server";
import { releaseVersionSchema, selectUpdateAsset, updateRequestSchema } from "./lib/desktop_release";
import { desktopAssetLocation, readDesktopRelease } from "./lib/github_releases";

const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };

export const check = httpAction(async (ctx, request) => {
  if (!await ctx.auth.getUserIdentity()) return new Response("Sign in required", { status: 401, headers });
  const url = new URL(request.url);
  const parsed = updateRequestSchema.safeParse(Object.fromEntries(url.searchParams));
  if (!parsed.success) return new Response("Invalid update request", { status: 400, headers });
  try {
    const data = await readDesktopRelease();
    if (!data) return new Response(null, { status: 204, headers });
    const selected = selectUpdateAsset(data.release, data.manifest, parsed.data, data.repository);
    if (!selected) return new Response(null, { status: 204, headers });
    const download = new URL("/desktop/updates/download", url.origin);
    download.search = new URLSearchParams({ ...parsed.data, version: data.manifest.version }).toString();
    return Response.json({ version: data.manifest.version, notes: data.manifest.notes, pub_date: data.manifest.pub_date,
      signature: selected.signature, url: download.href }, { headers });
  } catch {
    console.error("Desktop update check failed: verify private repository access and the published release manifest.");
    return new Response("Updates are temporarily unavailable", { status: 503, headers });
  }
});

export const download = httpAction(async (ctx, request) => {
  if (!await ctx.auth.getUserIdentity()) return new Response("Sign in required", { status: 401, headers });
  const url = new URL(request.url);
  const parsed = updateRequestSchema.extend({ version: releaseVersionSchema }).safeParse(Object.fromEntries(url.searchParams));
  if (!parsed.success) return new Response("Invalid download request", { status: 400, headers });
  try {
    const data = await readDesktopRelease(parsed.data.version);
    if (!data) return new Response("Release not found", { status: 404, headers });
    const selected = selectUpdateAsset(data.release, data.manifest, parsed.data, data.repository);
    if (!selected) return new Response("Artifact not found", { status: 404, headers });
    return new Response(null, { status: 302, headers: { ...headers, Location: await desktopAssetLocation(selected.asset.id) } });
  } catch {
    console.error("Desktop update download failed: verify release artifacts and GitHub download permissions.");
    return new Response("Download is temporarily unavailable", { status: 503, headers });
  }
});
