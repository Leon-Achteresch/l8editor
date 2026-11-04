import { requireMacSigning } from "./lib/desktop-release-preflight.mjs";

requireMacSigning(process.env);
await import("./prepare-desktop-release.mjs");
