import { importPKCS8, SignJWT } from "jose";
import { z } from "zod";
import { isAllowedMember } from "./member_access";

const accountSchema = z.object({
  $id: z.string().min(1).max(36),
  email: z.email(),
  emailVerification: z.literal(true),
  status: z.literal(true),
  name: z.string(),
});
const TOKEN_LIFETIME_SECONDS = 300;

function configuration() {
  const endpoint = process.env.APPWRITE_ENDPOINT;
  const projectId = process.env.APPWRITE_PROJECT_ID;
  const privateKey = process.env.APPWRITE_AUTH_PRIVATE_KEY;
  const issuer = process.env.CONVEX_SITE_URL;
  if (!endpoint || !/^https:\/\/(?:[a-z0-9-]+\.)?cloud\.appwrite\.io\/v1$/.test(endpoint)
    || !projectId || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,35}$/.test(projectId) || !privateKey || !issuer) {
    throw new Error("Authentication configuration unavailable");
  }
  return { endpoint, projectId, privateKey, issuer };
}

export async function exchangeAppwriteToken(request: Request): Promise<Response> {
  const headers = { "Cache-Control": "no-store", "Content-Type": "application/json" };
  const authorization = request.headers.get("Authorization");
  if (!authorization || !/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(authorization) || authorization.length > 8192) {
    return Response.json({ type: "user_unauthorized" }, { status: 401, headers });
  }
  try {
    const config = configuration();
    // Appwrite validates signature, project, expiry, account status and active session.
    // Never trust decoded client claims or accept a client-selected verification URL.
    const response = await fetch(`${config.endpoint}/account`, {
      headers: { "X-Appwrite-Project": config.projectId, "X-Appwrite-JWT": authorization.slice(7) },
      redirect: "error", signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      return Response.json({ type: response.status >= 500 || response.status === 429 ? "auth_unavailable" : "user_unauthorized" }, { status: response.status >= 500 || response.status === 429 ? 503 : 401, headers });
    }
    const result = accountSchema.safeParse(await response.json());
    if (!result.success) return Response.json({ type: "user_unauthorized" }, { status: 401, headers });
    const account = result.data;
    const subject = `appwrite:${config.projectId}:${account.$id}`;
    if (!isAllowedMember({ subject, issuer: config.issuer, tokenIdentifier: `${config.issuer}|${subject}`, email: account.email, emailVerified: true })) {
      return Response.json({ type: "user_access_denied" }, { status: 403, headers });
    }
    const issuedAt = Math.floor(Date.now() / 1000);
    const expiresAt = issuedAt + TOKEN_LIFETIME_SECONDS;
    const key = await importPKCS8(config.privateKey, "RS256");
    const token = await new SignJWT({ email: account.email, email_verified: true, name: account.name })
      .setProtectedHeader({ alg: "RS256", typ: "JWT", kid: "appwrite-1" })
      .setSubject(subject).setIssuer(config.issuer)
      .setAudience("l8editor").setIssuedAt(issuedAt).setExpirationTime(expiresAt).sign(key);
    return Response.json({ token, expiresAt, userId: account.$id }, { headers });
  } catch {
    // No provider response or credential is included in logs or errors.
    return Response.json({ type: "auth_unavailable" }, { status: 503, headers });
  }
}
