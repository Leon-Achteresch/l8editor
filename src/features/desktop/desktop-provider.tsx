import { DesktopUpdateContext } from "./lib/update-context";
import { useDesktopUpdates } from "./hooks/use-desktop-updates";
import { useNativeShellSession } from "./hooks/use-native-shell-session";
import { UpdateNotice } from "./update-notice";
import type { DesktopProviderProps } from "./types/desktop";
import "./desktop.css";

export function DesktopProvider({ children }: DesktopProviderProps) {
  const updates = useDesktopUpdates();
  const installing = updates.phase === "installing";
  useNativeShellSession(updates.check, installing);
  return <DesktopUpdateContext value={updates}>
    <div className="desktop-surface" inert={installing}>{children}<UpdateNotice /></div>
    {installing && <div className="desktop-install-shield" role="status">Update wird installiert. Bitte kurz warten …</div>}
  </DesktopUpdateContext>;
}
