import { checkMacSigning, checkWindowsSigning } from "./lib/desktop-release-preflight.mjs";

if (!checkMacSigning(process.env)) {
  console.warn("::warning::macOS builds are ad-hoc signed and not notarized; testers must allow the app on first launch.");
}
if (!checkWindowsSigning(process.env)) {
  console.warn("::warning::Windows installers are not signed; SmartScreen asks before the first start.");
}
await import("./prepare-desktop-release.mjs");
