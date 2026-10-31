import { IconButton } from "@/components/interaction/IconButton";
import { Minus, Square, X } from "lucide-react";
import { useState } from "react";
import { runWindowAction } from "./lib/window-actions";

export function WindowControls() {
  const [error, setError] = useState<string | null>(null);
  const run = async (action: "minimize" | "toggleMaximize" | "close") => {
    setError(null);
    try { await runWindowAction(action); }
    catch { setError("Fensteraktion fehlgeschlagen. Bitte erneut versuchen."); }
  };
  return <>
    <div className="window-controls" role="group" aria-label="Fenstersteuerung">
      <IconButton title="Minimieren" tooltip="Minimieren" icon={<Minus size={16} />} onClick={() => void run("minimize")} />
      <IconButton title="Maximieren oder wiederherstellen" tooltip="Maximieren oder wiederherstellen" icon={<Square size={14} />} onClick={() => void run("toggleMaximize")} />
      <IconButton title="Schließen" tooltip="Schließen" icon={<X size={16} />} onClick={() => void run("close")} />
    </div>
    {error && <p className="window-action-error" role="alert">{error}</p>}
  </>;
}
