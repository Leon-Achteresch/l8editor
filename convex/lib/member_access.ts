import type { UserIdentity } from "convex/server";
import { ConvexError } from "convex/values";

export const BETA_ACCESS_DENIED = "Beta access denied";

export function isAllowedMember(identity: UserIdentity, allowedDomains = process.env.ALLOWED_EMAIL_DOMAINS, allowedEmails = process.env.ALLOWED_EMAILS) {
  const domains = (allowedDomains ?? "").split(",").map((domain) => domain.trim().toLowerCase()).filter(Boolean);
  const emails = (allowedEmails ?? "").split(",").map((email) => email.trim().toLowerCase()).filter(Boolean);
  if (!domains.length && !emails.length) return true;
  if (!identity.email || identity.emailVerified === false) return false;
  const email = identity.email.toLowerCase();
  return emails.includes(email) || domains.includes(email.slice(email.lastIndexOf("@") + 1));
}

export async function requireMember(ctx: { auth: { getUserIdentity: () => Promise<UserIdentity | null> } }) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) throw new ConvexError("Sign in required");
  if (!isAllowedMember(identity)) throw new ConvexError(BETA_ACCESS_DENIED);
  return identity;
}
