import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { releaseVersionSchema, updateRequestSchema } from "./lib/desktop_release";
import { isAllowedMember } from "./lib/member_access";

const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
export const check = httpAction(async (ctx, request) => {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) return new Response("Sign in required", { status: 401, headers });
  if (!isAllowedMember(identity)) return new Response("Beta access denied", { status: 403, headers });
  const url = new URL(request.url);
  const parsed = updateRequestSchema.safeParse(Object.fromEntries(url.searchParams));
  if (!parsed.success) return new Response("Invalid update request", { status: 400, headers });
  const release = await ctx.runQuery(internal.desktopReleases.read, {});
  const asset = release?.assets.find((a) => a.platform === `${parsed.data.target}-${parsed.data.arch}`);
  if (!release || !asset?.url) return new Response(null, { status: 204, headers });
  return Response.json({ version: release.version, notes: release.notes,
    pub_date: new Date(release.publishedAt).toISOString(), signature: asset.signature, url: asset.url }, { headers });
});

export const download = httpAction(async (ctx, request) => {
  const url = new URL(request.url);
  const version = url.searchParams.get("version") ?? undefined;
  const platform = url.searchParams.get("platform");
  if (version && !releaseVersionSchema.safeParse(version).success) return new Response("Invalid version", { status: 400, headers });
  const release = await ctx.runQuery(internal.desktopReleases.read, { version });
  if (!release) return new Response("No release available", { status: 404, headers });
  if (platform) {
    const asset = release.assets.find((a) => a.platform === platform);
    return asset?.installerUrl ? new Response(null, { status: 302, headers: { ...headers, Location: asset.installerUrl } })
      : new Response("Platform unavailable", { status: 404, headers });
  }
  return new Response(`<!doctype html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>L8 Editor Downloads</title><main><h1>L8 Editor ${release.version}</h1><p>Beta · macOS derzeit ohne Apple-Notarisierung.</p><ul>${[
    ["darwin-aarch64", "macOS · Apple Silicon"], ["darwin-x86_64", "macOS · Intel"],
    ["windows-x86_64", "Windows · x64"], ["linux-x86_64", "Linux · x64"],
  ].map(([key, label]) => `<li><a href="?platform=${key}&amp;version=${release.version}">${label}</a></li>`).join("")}</ul></main></html>`, {
    headers: { ...headers, "Content-Type": "text/html; charset=utf-8", "Content-Security-Policy": "default-src 'none'; base-uri 'none'; frame-ancestors 'none'" },
  });
});
