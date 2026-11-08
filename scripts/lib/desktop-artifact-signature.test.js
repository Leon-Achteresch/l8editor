// @vitest-environment node
import { expect, it } from "vitest";
import { createHash, generateKeyPairSync, randomBytes, sign } from "node:crypto";
import { verifyArtifactSignature } from "./desktop-artifact-signature.mjs";
function signedArtifact() {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const id = randomBytes(8);
  const payload = Buffer.from("installer bytes");
  const digest = createHash("blake2b512").update(payload).digest();
  const signature = sign(null, digest, privateKey);
  const comment = "timestamp:1\tfile:editor.exe";
  const global = sign(null, Buffer.concat([signature, Buffer.from(comment)]), privateKey);
  const document = `untrusted comment: signature\n${Buffer.concat([Buffer.from("ED"), id, signature]).toString("base64")}\ntrusted comment: ${comment}\n${global.toString("base64")}\n`;
  const keyBytes = publicKey.export({ format: "der", type: "spki" }).subarray(-32);
  const key = `untrusted comment: public key\n${Buffer.concat([Buffer.from("Ed"), id, keyBytes]).toString("base64")}\n`;
  return { payload, document, signature: Buffer.from(document).toString("base64"), publicKey: Buffer.from(key).toString("base64") };
}
it("verifies the signed installer against the installed application's public key", () => {
  const artifact = signedArtifact();
  expect(() => verifyArtifactSignature(artifact.payload, artifact.signature, artifact.publicKey)).not.toThrow();
});
it("rejects tampered installers, comments, foreign keys and malformed signatures", () => {
  const artifact = signedArtifact();
  expect(() => verifyArtifactSignature(Buffer.from("modified installer"), artifact.signature, artifact.publicKey)).toThrow();
  expect(() => verifyArtifactSignature(artifact.payload, artifact.signature, signedArtifact().publicKey)).toThrow();
  expect(() => verifyArtifactSignature(artifact.payload, Buffer.from(artifact.document.replace("timestamp:1", "timestamp:2")).toString("base64"), artifact.publicKey)).toThrow();
  expect(() => verifyArtifactSignature(artifact.payload, "invalid", artifact.publicKey)).toThrow();
});
