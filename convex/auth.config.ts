import type { AuthConfig } from "convex/server";
import { parseAppwriteJwks } from "./lib/appwrite_jwks";

const issuer = process.env.CONVEX_SITE_URL;
const jwks = process.env.APPWRITE_AUTH_JWKS;
const legacyClerkIssuer = process.env.CLERK_JWT_ISSUER_DOMAIN;
if (!issuer || !jwks) throw new Error("Configure APPWRITE_AUTH_JWKS in the Convex deployment");

export default {
  providers: [
    { type: "customJwt", applicationID: "l8editor", issuer,
      jwks: `data:text/plain;charset=utf-8;base64,${btoa(parseAppwriteJwks(jwks))}`, algorithm: "RS256" },
    ...(legacyClerkIssuer ? [{ domain: legacyClerkIssuer, applicationID: "convex" }] : []),
  ],
} satisfies AuthConfig;
