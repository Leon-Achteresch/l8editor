import type { AppShellProps } from "./types/app-shell";
import { AppHeader } from "./app-header";
import { AppNavRail } from "./app-nav-rail";
import "./app-shell.css";

export function AppShell({ children }: AppShellProps) {
  return <div className="app-shell"><AppHeader /><div className="app-frame"><AppNavRail /><main data-slot="app-workspace-shell" className="app-workspace-shell">{children}</main></div></div>;
}
