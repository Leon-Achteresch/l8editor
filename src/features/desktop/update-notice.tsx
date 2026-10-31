import { useContext, useState } from "react";
import { X } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { DesktopUpdateContext } from "./lib/update-context";

export function UpdateNotice() {
  const updates = useContext(DesktopUpdateContext);
  const [dismissed, setDismissed] = useState<string | null>(null);
  const notice = updates ? `${updates.version}:${updates.phase}` : null;
  if (!updates || dismissed === notice || !["available", "downloaded", "installed"].includes(updates.phase)) return null;
  return <aside className="desktop-update-notice" aria-label="App-Update">
    <span>{updates.phase === "installed" ? "Update installiert. Neustart möglich." : `Version ${updates.version} ${updates.phase === "downloaded" ? "bereit zur Installation" : "verfügbar"}.`}</span>
    <a href="#/settings/desktop">Zum Update</a>
    <IconButton icon={<X size={14} />} title="Update-Hinweis schließen" tooltip="Update-Hinweis schließen" onClick={() => setDismissed(notice)} />
  </aside>;
}
