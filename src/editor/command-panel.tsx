import { useState } from "react";
import { parseParams } from "./lib/engine";
import type { CommandPanelProps } from "./types/editor";

export function CommandPanel({ commands, busy, execute }: CommandPanelProps) {
  const [filter, setFilter] = useState("");
  const [id, setId] = useState("");
  const [params, setParams] = useState("{}");
  const [error, setError] = useState<string | null>(null);
  const selected = commands.find((command) => command.id === id);
  const matches = commands.filter((command) => `${command.id} ${command.label}`.toLowerCase().includes(filter.toLowerCase()));
  return <section className="command-panel">
    <h2>Engine-Befehle <span>{commands.length}</span></h2>
    <p>Alle registrierten Befehle. UI-gebundene Aktionen können im Headless-Modus eine Fehlermeldung liefern.</p>
    <input aria-label="Befehle suchen" placeholder="Effekte, Keyframes, 3D, Export …" value={filter} onChange={(event) => setFilter(event.target.value)} />
    <select aria-label="Engine-Befehl" size={7} value={id} onChange={(event) => setId(event.target.value)}>
      {matches.map((command) => <option key={command.id} value={command.id}>{command.enabled ? "" : "⦸ "}{command.label} · {command.id}</option>)}
    </select>
    <code className="params-doc">{selected?.params || "Befehl auswählen"}</code>
    {selected?.why && <p>{selected.why}</p>}
    <label>Parameter als JSON<textarea aria-label="Befehlsparameter" spellCheck={false} rows={5} value={params} onChange={(event) => setParams(event.target.value)} /></label>
    <button disabled={busy || !selected?.enabled} onClick={async () => {
      setError(null);
      try { await execute(id, parseParams(params)); } catch (cause) { setError(String(cause)); }
    }}>Befehl ausführen</button>
    {error && <p role="alert">{error}</p>}
  </section>;
}
