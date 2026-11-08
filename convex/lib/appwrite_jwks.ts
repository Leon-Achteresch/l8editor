import { z } from "zod";

const publicKey = z.object({
  kty: z.literal("RSA"), alg: z.literal("RS256"), use: z.literal("sig"),
  kid: z.string().min(1), n: z.string().regex(/^[A-Za-z0-9_-]{256,}$/), e: z.string().regex(/^[A-Za-z0-9_-]+$/),
}).strict();
const keyset = z.object({ keys: z.array(publicKey).min(1).max(8) }).strict();

export function parseAppwriteJwks(value: string): string {
  try {
    const parsed = keyset.parse(JSON.parse(value));
    if (!parsed.keys.some(key => key.kid === "appwrite-1")) throw new Error("Missing active key");
    if (new Set(parsed.keys.map(key => key.kid)).size !== parsed.keys.length) throw new Error("Duplicate key ID");
    return JSON.stringify(parsed);
  } catch {
    throw new Error("APPWRITE_AUTH_JWKS must contain valid public RS256 keys including appwrite-1");
  }
}
