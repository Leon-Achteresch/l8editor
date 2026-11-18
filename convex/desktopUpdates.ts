import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { updateRequestSchema } from "./lib/desktop_release";
import { isAllowedMember } from "./lib/member_access";

const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
export const check = httpAction(async (ctx, request) => {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) return new Response("Sign in required", { status: 401, headers });
  const domains = process.env.ALLOWED_EMAIL_DOMAINS;
  const emails = process.env.ALLOWED_EMAILS;
  const allowlistConfigured = [domains, emails].some((value) => value?.split(",").some((entry) => entry.trim()));
  if (!allowlistConfigured || identity.emailVerified !== true || !isAllowedMember(identity, domains, emails)) {
    return new Response("Beta access denied", { status: 403, headers });
  }
  const url = new URL(request.url);
  const parsed = updateRequestSchema.safeParse(Object.fromEntries(url.searchParams));
  if (!parsed.success) return new Response("Invalid update request", { status: 400, headers });
  const release = await ctx.runQuery(internal.desktopReleases.read, {});
  const asset = release?.assets.find((a) => a.platform === `${parsed.data.target}-${parsed.data.arch}`);
  if (!release || !asset?.url) return new Response(null, { status: 204, headers });
  return Response.json({ version: release.version, notes: release.notes,
    pub_date: new Date(release.publishedAt).toISOString(), signature: asset.signature, url: asset.url }, { headers });
});
