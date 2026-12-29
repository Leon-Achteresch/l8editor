import { DesktopUpdateContext } from "./lib/update-context";
import { useDesktopUpdates } from "./hooks/use-desktop-updates";
import { useDesktopInfo } from "./hooks/use-desktop-info";
import { useNativeShellSession } from "./hooks/use-native-shell-session";
import { WhatsNewDialog } from "@/features/release-notes/WhatsNewDialog";
import { useEditorSettings } from "@/stores/editor-settings-store";
import { UpdateNotice } from "./update-notice";
import type { DesktopProviderProps } from "./types/desktop";
import "./desktop.css";

export function DesktopProvider({ children }: DesktopProviderProps) {
  const { data: info } = useDesktopInfo();
  const updates = useDesktopUpdates(useEditorSettings((state) => state.updates.mode));
  const installing = updates.phase === "installing";
  useNativeShellSession(updates.check, installing);
  return <DesktopUpdateContext value={updates}>
    <div className="desktop-surface" inert={installing}>{children}<UpdateNotice /><WhatsNewDialog version={info?.version} /></div>
    {installing && <div className="desktop-install-shield" role="status">Update wird installiert. Bitte kurz warten …</div>}
  </DesktopUpdateContext>;
}
