import { ConvexError, v } from "convex/values";
import { action, internalMutation, internalQuery, mutation, query, httpAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { base64url, CANVA_SCOPES, config, exportSchema, listingSchema, randomSecret, tokens } from "./lib/canva";

export const status = query({ args: {}, handler: async (ctx) => {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) return { connected: false, configured: false, owner: null };
  return { owner: identity.tokenIdentifier, configured: Boolean(process.env.CANVA_CLIENT_ID && process.env.CANVA_CLIENT_SECRET), connected: Boolean(await ctx.db.query("canvaConnections").withIndex("by_owner", q => q.eq("owner", identity.tokenIdentifier)).unique()) };
} });
export const begin = action({ args: {}, handler: async (ctx): Promise<string> => {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) throw new ConvexError("Sign in required");
  const { clientId, redirect } = config();
  const verifier = randomSecret();
  const state = randomSecret();
  await ctx.runMutation(internal.canva.saveAuth, { owner: identity.tokenIdentifier, verifier, state });
  const challenge = base64url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))));
  return `https://www.canva.com/api/oauth/authorize?${new URLSearchParams({ client_id: clientId, redirect_uri: redirect, response_type: "code", scope: CANVA_SCOPES, state, code_challenge: challenge, code_challenge_method: "S256" })}`;
} });
export const saveAuth = internalMutation({ args: { owner: v.string(), verifier: v.string(), state: v.string() }, handler: (ctx, args) => ctx.db.insert("canvaAuth", { ...args, expiresAt: Date.now() + 600_000 }) });
export const consumeAuth = internalMutation({ args: { state: v.string() }, handler: async (ctx, { state }) => {
  const pending = await ctx.db.query("canvaAuth").withIndex("by_state", q => q.eq("state", state)).unique();
  if (!pending) throw new Error("Ungültige Canva-Anmeldung.");
  await ctx.db.delete(pending._id);
  if (pending.expiresAt < Date.now()) throw new Error("Canva-Anmeldung abgelaufen.");
  return pending;
} });
export const saveConnection = internalMutation({ args: { owner: v.string(), accessToken: v.string(), refreshToken: v.string(), expiresAt: v.number(), create: v.boolean() }, handler: async (ctx, { create, ...args }) => {
  const current = await ctx.db.query("canvaConnections").withIndex("by_owner", q => q.eq("owner", args.owner)).unique();
  if (current) await ctx.db.replace(current._id, args);
  else if (create) await ctx.db.insert("canvaConnections", args);
} });
export const connection = internalQuery({ args: { owner: v.string() }, handler: (ctx, { owner }) => ctx.db.query("canvaConnections").withIndex("by_owner", q => q.eq("owner", owner)).unique() });
export const claimRefresh = internalMutation({ args: { owner: v.string() }, handler: async (ctx, { owner }) => {
  const current = await ctx.db.query("canvaConnections").withIndex("by_owner", q => q.eq("owner", owner)).unique();
  if (!current || (current.refreshingUntil ?? 0) > Date.now()) return false;
  await ctx.db.patch(current._id, { refreshingUntil: Date.now() + 30_000 });
  return true;
} });
export const disconnect = mutation({ args: {}, handler: async (ctx) => {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) throw new ConvexError("Sign in required");
  const current = await ctx.db.query("canvaConnections").withIndex("by_owner", q => q.eq("owner", identity.tokenIdentifier)).unique();
  if (current) await ctx.db.delete(current._id);
  // Also invalidate pending authorizations so an old callback cannot reconnect.
  for (const pending of await ctx.db.query("canvaAuth").withIndex("by_owner", q => q.eq("owner", identity.tokenIdentifier)).collect()) if (pending.owner === identity.tokenIdentifier) await ctx.db.delete(pending._id);
} });
export const callback = httpAction(async (ctx, request) => {
  const url = new URL(request.url);
  try {
    const pending = await ctx.runMutation(internal.canva.consumeAuth, { state: url.searchParams.get("state") ?? "" });
    const code = url.searchParams.get("code");
    if (!code || url.searchParams.has("error")) throw new Error("Abgebrochen");
    const result = await tokens(new URLSearchParams({ grant_type: "authorization_code", code, code_verifier: pending.verifier, redirect_uri: config().redirect }));
    await ctx.runMutation(internal.canva.saveConnection, { owner: pending.owner, accessToken: result.access_token, refreshToken: result.refresh_token, expiresAt: Date.now() + result.expires_in * 1000, create: true });
    return new Response("Canva ist verbunden. Du kannst dieses Fenster schließen und zum Editor zurückkehren.", { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
  } catch {
    return new Response("Canva konnte nicht verbunden werden. Bitte starte die Verbindung erneut im Editor.", { status: 400, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
  }
});
export const request = action({ args: { operation: v.union(v.literal("designs"), v.literal("export"), v.literal("exportStatus")), id: v.optional(v.string()), continuation: v.optional(v.string()), search: v.optional(v.string()), format: v.optional(v.union(v.literal("png"), v.literal("mp4"), v.literal("pdf"))) }, handler: async (ctx, args): Promise<unknown> => {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) throw new ConvexError("Sign in required");
  const owner = identity.tokenIdentifier;
  const current = await ctx.runQuery(internal.canva.connection, { owner });
  if (!current) throw new ConvexError("Bitte Canva verbinden.");
  let accessToken = current.accessToken;
  if (current.expiresAt < Date.now() + 60_000) {
    if (!await ctx.runMutation(internal.canva.claimRefresh, { owner })) throw new ConvexError("Canva-Verbindung wird aktualisiert. Bitte erneut versuchen.");
    const result = await tokens(new URLSearchParams({ grant_type: "refresh_token", refresh_token: current.refreshToken }));
    accessToken = result.access_token;
    await ctx.runMutation(internal.canva.saveConnection, { owner, accessToken, refreshToken: result.refresh_token, expiresAt: Date.now() + result.expires_in * 1000, create: false });
  }
  const query = new URLSearchParams();
  if (args.continuation) query.set("continuation", args.continuation);
  if (args.search) query.set("query", args.search);
  let path = `designs?${query}`;
  if (args.operation !== "designs" && !args.id) throw new ConvexError("Canva-ID fehlt.");
  if (args.operation === "export") path = "exports";
  if (args.operation === "exportStatus") path = `exports/${encodeURIComponent(args.id ?? "")}`;
  const response = await fetch(`https://api.canva.com/rest/v1/${path}`, { method: args.operation === "export" ? "POST" : "GET", headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" }, ...(args.operation === "export" ? { body: JSON.stringify({ design_id: args.id, format: args.format === "mp4" ? { type: "mp4", quality: "horizontal_1080p" } : { type: args.format ?? "png" } }) } : {}) });
  if (!response.ok) throw new ConvexError(response.status === 401 ? "Canva-Verbindung abgelaufen. Bitte neu verbinden." : response.status === 429 ? "Canva ist ausgelastet. Bitte später erneut versuchen." : "Canva konnte die Anfrage nicht ausführen. Prüfe Berechtigung und Exportformat.");
  return (args.operation === "designs" ? listingSchema : exportSchema).parse(await response.json());
} });
