import { BackendIndicator } from "@/convex/backend-indicator";
import { Outlet } from "@tanstack/react-router";
import { lazy, Suspense, useEffect } from "react";
import { uiPreferencesSchema, useUiStore } from "@/stores/ui-store";

const Devtools = import.meta.env.DEV
  ? lazy(() => import("@/components/devtools"))
  : () => null;

function App() {
  const theme = useUiStore((state) => state.theme);
  const setTheme = useUiStore((state) => state.setTheme);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const update = () => document.documentElement.classList.toggle(
      "dark", theme === "dark" || (theme === "system" && media.matches),
    );
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, [theme]);

  return (
    <main>
      <Outlet />
      <BackendIndicator />
      <label className="editor-theme">
        Appearance
        <select aria-label="Appearance" value={theme} onChange={(event) => setTheme(uiPreferencesSchema.shape.theme.parse(event.currentTarget.value))}>
          <option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option>
        </select>
      </label>
      <Suspense fallback={null}>
        <Devtools />
      </Suspense>
    </main>
  );
}

export default App;
