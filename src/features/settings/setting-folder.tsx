import { useState } from "react";
import { FolderOpen } from "lucide-react";
import { open } from "@tauri-apps/plugin-dialog";
import { Button } from "@/components/ui/button";
import { engineCall } from "@/editor/lib/engine";
import { errorMessage } from "@/lib/error-message";
import { SETTINGS } from "./lib/catalogue";
import { SettingRow } from "./setting-row";
import type { SettingFolderProps } from "./types/controls";

export function SettingFolder({ id, value, fallback, disabled, onChange, children }: SettingFolderProps) {
  const [error, setError] = useState<string | null>(null);
  const [choosing, setChoosing] = useState(false);
  const title = SETTINGS[id].title;
  const choose = async () => {
    setChoosing(true);
    setError(null);
    try {
      const path = await open({ title, directory: true, multiple: false, defaultPath: value || undefined });
      if (!path) return;
      await engineCall("l8.checkFolder", { path });
      onChange(path);
    } catch (cause) {
      setError(errorMessage(cause, "Ordner konnte nicht gewählt werden."));
    } finally { setChoosing(false); }
  };
  return <SettingRow id={id} description={value || fallback} control={<div className="settings-actions">
    {value && <Button variant="ghost" size="sm" disabled={disabled || choosing} onClick={() => { setError(null); onChange(""); }}>Standard</Button>}
    <Button variant="secondary" size="sm" disabled={disabled || choosing} aria-label={`${title} ändern`} onClick={() => void choose()}><FolderOpen aria-hidden="true" />Ändern …</Button>
  </div>}>
    {(error || children) && <>{error && <p role="alert">{error}</p>}{children}</>}
  </SettingRow>;
}
