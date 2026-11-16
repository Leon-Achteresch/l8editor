import { ConvexError } from "convex/values";
import type { Auth } from "convex/server";

// A private installation capability isolates Canva connections without Appwrite.
export async function canvaOwner(auth: Auth, localKey?: string) {
  if (localKey !== undefined) {
    if (!/^[a-f0-9]{64}$/.test(localKey)) throw new ConvexError("Ungültige Canva-Sitzung.");
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(localKey));
    return `local:${Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("")}`;
  }
  const identity = await auth.getUserIdentity();
  if (!identity) throw new ConvexError("Sign in required");
  return identity.tokenIdentifier;
}
