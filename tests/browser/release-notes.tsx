import { mockIPC, mockWindows } from "@tauri-apps/api/mocks";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "@tanstack/react-router";
import { DesktopProvider } from "../../src/features/desktop/desktop-provider";
import { NativeShellProvider } from "../../src/features/desktop/native-shell-provider";
import { BUNDLED_RELEASES } from "../../src/features/release-notes/lib/bundled-releases";
import { createQueryClient } from "../../src/lib/query-client";
import { AppProviders } from "../../src/providers/app-providers";
import { MotionProvider } from "../../src/providers/motion-provider";
import { createAppRouter } from "../../src/router";
import { useUiStore } from "../../src/stores/ui-store";
import "../../src/App.css";

const options = new URLSearchParams(location.search);
const updated = options.get("view") === "updated";
const installed = BUNDLED_RELEASES[0].version;
const [major, minor] = installed.split(".").map(Number);
const upcoming = [2, 1].map((step) => ({
  version: `${major}.${minor + step}.0`,
  date: `2027-01-${10 + step}`,
  new: [{ de: `Neue Funktion aus Version ${major}.${minor + step}.0.`, en: "New feature." }],
  improved: [],
  fixed: [{ de: "Der Export bleibt bei sehr langen Projekten nicht mehr stehen und zeigt den Fortschritt bis zum Schluss an.", en: "Export no longer stops." }],
}));

localStorage.clear();
localStorage.setItem("l8editor:seen-version", updated ? "0.0.0" : installed);
Object.assign(window, { isTauri: true });
mockWindows("main");
mockIPC((command) => {
  if (command === "desktop_info") return { version: installed, platform: "windows", arch: "x86_64", updatesConfigured: true };
  if (command === "plugin:updater|check") {
    return updated ? null : { rid: 1, currentVersion: installed, version: upcoming[0].version, body: "Text", rawJson: { releaseNotes: [...upcoming, ...BUNDLED_RELEASES] } };
  }
  if (command.startsWith("plugin:")) return new Promise(() => {});
  throw new Error("Nicht Teil der Testdaten.");
});
useUiStore.getState().setTheme(options.get("theme") === "dark" ? "dark" : "light");
location.hash = "/settings/desktop";

const root = document.getElementById("root");
if (!root) throw new Error("Fehlendes Testwurzelelement");
const queryClient = createQueryClient();
createRoot(root).render(<MotionProvider>
  <NativeShellProvider>
    <AppProviders queryClient={queryClient}>
      <DesktopProvider><RouterProvider router={createAppRouter(queryClient)} /></DesktopProvider>
    </AppProviders>
  </NativeShellProvider>
</MotionProvider>);

if (options.get("view") === "history") {
  const timer = window.setInterval(() => {
    const trigger = Array.from(document.querySelectorAll("button")).find((button) => button.textContent?.includes("Versionen anzeigen"));
    if (!trigger) return;
    window.clearInterval(timer);
    trigger.click();
    window.setTimeout(() => trigger.scrollIntoView({ block: "start" }), 800);
  }, 100);
}
