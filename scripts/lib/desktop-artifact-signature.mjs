import { createHash, createPublicKey, verify } from "node:crypto";

// Tauri encodes a Minisign document as base64. Verify both the payload and
// its trusted comment, matching minisign-verify used by the native updater.
export function verifyArtifactSignature(bytes, signature, publicKey) {
  const keyLines = Buffer.from(publicKey, "base64").toString("utf8").trim().split(/\r?\n/);
  const lines = Buffer.from(signature, "base64").toString("utf8").trim().split(/\r?\n/);
  const key = Buffer.from(keyLines[1] ?? "", "base64");
  const signed = Buffer.from(lines[1] ?? "", "base64");
  const global = Buffer.from(lines[3] ?? "", "base64");
  if (key.length !== 42 || signed.length !== 74 || global.length !== 64 || !lines[2]?.startsWith("trusted comment: ") || !["Ed", "ED"].includes(key.subarray(0, 2).toString()) || signed.subarray(0, 2).toString() !== "ED" || !key.subarray(2, 10).equals(signed.subarray(2, 10))) {
    throw new Error("Invalid artifact signing key or signature.");
  }
  const verifier = createPublicKey({ key: Buffer.concat([Buffer.from("302a300506032b6570032100", "hex"), key.subarray(10)]), format: "der", type: "spki" });
  const payloadSignature = signed.subarray(10);
  const digest = createHash("blake2b512").update(bytes).digest();
  const comment = Buffer.from(lines[2].slice("trusted comment: ".length));
  if (!verify(null, digest, verifier, payloadSignature) || !verify(null, Buffer.concat([payloadSignature, comment]), verifier, global)) {
    throw new Error("Artifact signature verification failed.");
  }
}
