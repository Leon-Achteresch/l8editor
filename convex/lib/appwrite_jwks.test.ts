import { expect, it } from "vitest";
import { parseAppwriteJwks } from "./appwrite_jwks";
const key = { kty: "RSA", alg: "RS256", use: "sig", kid: "appwrite-1", n: "A".repeat(342), e: "AQAB" };
it("accepts a public keyset and canonicalizes its JSON", () => {
  expect(JSON.parse(parseAppwriteJwks(JSON.stringify({ keys: [key] }, null, 2)))).toEqual({ keys: [key] });
});
it("rejects shell-escaped JSON before deployment", () => {
  expect(() => parseAppwriteJwks(JSON.stringify({ keys: [key] }).replaceAll('"', '\\"'))).toThrow("valid public RS256");
});
it("refuses accidental publication of a private key", () => {
  expect(() => parseAppwriteJwks(JSON.stringify({ keys: [{ ...key, d: "private-material" }] }))).toThrow("valid public RS256");
});
it("rejects missing, duplicated or unsupported signing keys", () => {
  for (const keys of [[], [key, key], [{ ...key, kid: "other" }], [{ ...key, alg: "HS256" }]]) {
    expect(() => parseAppwriteJwks(JSON.stringify({ keys }))).toThrow();
  }
});
