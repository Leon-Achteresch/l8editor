import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { effectsQueryOptions } from "./lib/effects";
import type { EffectsPanelProps } from "./types/properties";

export function EffectsPanel({ context }: EffectsPanelProps) {
  const [filter, setFilter] = useState("");
  const [selected, setSelected] = useState("");
  const effects = useQuery({ ...effectsQueryOptions, enabled: context !== null });
  const visible = effects.data?.filter((effect) => `${effect.name} ${effect.category} ${effect.id}`.toLowerCase().includes(filter.toLowerCase())) ?? [];
  const selection = visible.find((effect) => effect.id === selected);
  return <section className="effects-panel" aria-label="Effektbibliothek">
    <h2>Effekte hinzufügen <span>{effects.data?.length ?? 0}</span></h2>
    {!context ? <p className="muted">Wähle zuerst eine Ebene.</p> : <>
      <input aria-label="Effekte suchen" placeholder="Effekt oder Kategorie suchen" value={filter} onChange={(event) => setFilter(event.target.value)} />
      {effects.isLoading && <p role="status">Effekte werden geladen …</p>}
      {effects.isError && <p role="alert">{effects.error.message}<button onClick={() => { void effects.refetch(); }}>Erneut laden</button></p>}
      {!effects.isLoading && !effects.isError && !visible.length && <p>Keine passenden Effekte.</p>}
      {visible.length > 0 && <select aria-label="Effekt auswählen" size={5} value={selection?.id ?? ""} onChange={(event) => setSelected(event.target.value)}>
        {visible.map((effect) => <option key={effect.id} value={effect.id}>{effect.name} · {effect.category}</option>)}
      </select>}
      <button disabled={context.busy || !selection} onClick={() => { void context.execute("effect.apply", { comp: context.comp, layers: [context.layer], effect: selected }); }}>Effekt anwenden</button>
    </>}
  </section>;
}
