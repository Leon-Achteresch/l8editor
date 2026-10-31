import { BackendIndicator } from "@/convex/backend-indicator";
import { Outlet } from "@tanstack/react-router";
import { useEffect } from "react";
import { AppShell } from "@/features/shell/app-shell";
import { useUiStore } from "@/stores/ui-store";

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
    </AppShell>
  );
}

export default App;
