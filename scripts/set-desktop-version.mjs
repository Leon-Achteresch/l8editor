import { setDesktopVersion } from "./lib/set-desktop-version.mjs";
await setDesktopVersion(new URL("../", import.meta.url), process.env.DESKTOP_RELEASE_VERSION);
console.log(`Desktop release version: ${process.env.DESKTOP_RELEASE_VERSION}`);
