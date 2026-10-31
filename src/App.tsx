import { BackendIndicator } from "@/convex/backend-indicator";
import { Outlet } from "@tanstack/react-router";
import { lazy, Suspense, useEffect } from "react";
import { AppShell } from "@/features/shell/app-shell";
import { useUiStore } from "@/stores/ui-store";

const Devtools = import.meta.env.DEV
  ? lazy(() => import("@/components/devtools"))
  : () => null;

function App() {
  const theme = useUiStore((state) => state.theme);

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
    <AppShell>
      <Outlet />
      <BackendIndicator />
      <Suspense fallback={null}>
        <Devtools />
      </Suspense>
    </AppShell>
  );
}

export default App;
