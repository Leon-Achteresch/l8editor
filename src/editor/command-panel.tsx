import { MotionTextarea } from "@/components/interaction/MotionTextarea";
import { MotionSelect } from "@/components/interaction/MotionSelect";
import { MotionInput } from "@/components/interaction/MotionInput";
import { m } from "motion/react";
import { useMotionFeedback } from "@/hooks/use-motion-feedback";
import { MotionButton } from "@/components/interaction/MotionButton";
import { useState } from "react";
import { parseParams } from "./lib/engine";
import type { CommandPanelProps } from "./types/editor";

export function CommandPanel({ commands, busy, execute }: CommandPanelProps) {
  const { reveal } = useMotionFeedback();
  const [filter, setFilter] = useState("");
  const [id, setId] = useState("");
  const [params, setParams] = useState("{}");
  const [error, setError] = useState<string | null>(null);
  const matches = commands.filter((command) => `${command.id} ${command.label}`.toLowerCase().includes(filter.toLowerCase()));
  const selected = matches.find((command) => command.id === id);
  return <m.section {...reveal} className="command-panel">
    <h2>Engine-Befehle <span>{commands.length}</span></h2>
    <p>Alle registrierten Befehle. UI-gebundene Aktionen können im Headless-Modus eine Fehlermeldung liefern.</p>
    <MotionInput aria-label="Befehle suchen" placeholder="Effekte, Keyframes, 3D, Export …" value={filter} onChange={(event) => setFilter(event.target.value)} />
    <MotionSelect aria-label="Engine-Befehl" size={7} value={selected?.id ?? ""} onChange={(event) => setId(event.target.value)}>
      <option value="" disabled>Befehl auswählen</option>
      {matches.map((command) => <option key={command.id} value={command.id}>{command.enabled ? "" : "⦸ "}{command.label} · {command.id}</option>)}
    </MotionSelect>
    <code className="params-doc">{selected?.params || "Befehl auswählen"}</code>
    {selected?.why && <p>{selected.why}</p>}
    <label>Parameter als JSON<MotionTextarea aria-label="Befehlsparameter" spellCheck={false} rows={5} value={params} onChange={(event) => setParams(event.target.value)} /></label>
    <MotionButton disabled={busy || !selected?.enabled} onClick={async () => {
      setError(null);
      try { await execute(id, parseParams(params)); } catch (cause) { setError(String(cause)); }
    }}>Befehl ausführen</MotionButton>
    {error && <p role="alert">{error}</p>}
  </m.section>;
}
