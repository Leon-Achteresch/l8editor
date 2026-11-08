import { z } from "zod";

export const CANVA_SCOPES = "design:meta:read design:content:read";
export const tokenSchema = z.object({ access_token: z.string(), refresh_token: z.string(), expires_in: z.number().positive() });
export const listingSchema = z.object({ items: z.array(z.object({ id: z.string(), title: z.string().optional(), name: z.string().optional(), thumbnail: z.object({ url: z.string().url() }).optional() })), continuation: z.string().optional() });
export const exportSchema = z.object({ job: z.object({ id: z.string(), status: z.enum(["in_progress", "success", "failed"]), urls: z.array(z.string().url()).optional() }) });
export function config() {
  const clientId = process.env.CANVA_CLIENT_ID;
  const secret = process.env.CANVA_CLIENT_SECRET;
  const site = process.env.CONVEX_SITE_URL;
  if (!clientId || !secret || !site) throw new Error("Canva ist noch nicht konfiguriert.");
  return { clientId, secret, redirect: `${site}/canva/callback` };
}
export async function tokens(body: URLSearchParams) {
  const { clientId, secret } = config();
  const response = await fetch("https://api.canva.com/rest/v1/oauth/token", { method: "POST", headers: { Authorization: `Basic ${btoa(`${clientId}:${secret}`)}`, "Content-Type": "application/x-www-form-urlencoded" }, body: body.toString() });
  if (!response.ok) throw new Error("Canva-Anmeldung fehlgeschlagen. Bitte erneut verbinden.");
  return tokenSchema.parse(await response.json());
}
export function randomSecret() {
  return base64url(crypto.getRandomValues(new Uint8Array(32)));
}
export function base64url(bytes: Uint8Array) {
  return btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}
