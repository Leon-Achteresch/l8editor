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
      <button type="button" aria-label="Minimieren" onClick={() => void run("minimize")}><Minus size={16} /></button>
      <button type="button" aria-label="Maximieren oder wiederherstellen" onClick={() => void run("toggleMaximize")}><Square size={14} /></button>
      <button type="button" aria-label="Schließen" onClick={() => void run("close")}><X size={16} /></button>
    </div>
    {error && <p className="window-action-error" role="alert">{error}</p>}
  </>;
}
