import { checkMacSigning } from "./lib/desktop-release-preflight.mjs";

if (!checkMacSigning(process.env)) {
  console.warn("::warning::macOS builds are ad-hoc signed and not notarized; testers must allow the app on first launch.");
}
await import("./prepare-desktop-release.mjs");
