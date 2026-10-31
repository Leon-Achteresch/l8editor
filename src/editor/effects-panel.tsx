import { MotionSelect } from "@/components/interaction/MotionSelect";
import { MotionInput } from "@/components/interaction/MotionInput";
import { m } from "motion/react";
import { useMotionFeedback } from "@/hooks/use-motion-feedback";
import { MotionButton } from "@/components/interaction/MotionButton";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { effectsQueryOptions } from "./lib/effects";
import type { EffectsPanelProps } from "./types/properties";

export function EffectsPanel({ context }: EffectsPanelProps) {
  const { reveal } = useMotionFeedback();
  const [filter, setFilter] = useState("");
  const [selected, setSelected] = useState("");
  const effects = useQuery({ ...effectsQueryOptions, enabled: context !== null });
  const visible = effects.data?.filter((effect) => `${effect.name} ${effect.category} ${effect.id}`.toLowerCase().includes(filter.toLowerCase())) ?? [];
  const selection = visible.find((effect) => effect.id === selected);
  return <m.section {...reveal} className="effects-panel" aria-label="Effektbibliothek">
    <h2>Effekte hinzufügen <span>{effects.data?.length ?? 0}</span></h2>
    {!context ? <p className="muted">Wähle zuerst eine Ebene.</p> : <>
      <MotionInput aria-label="Effekte suchen" placeholder="Effekt oder Kategorie suchen" value={filter} onChange={(event) => setFilter(event.target.value)} />
      {effects.isLoading && <p role="status">Effekte werden geladen …</p>}
      {effects.isError && <p role="alert">{effects.error.message}<MotionButton onClick={() => { void effects.refetch(); }}>Erneut laden</MotionButton></p>}
      {!effects.isLoading && !effects.isError && !visible.length && <p>Keine passenden Effekte.</p>}
      {visible.length > 0 && <MotionSelect aria-label="Effekt auswählen" size={5} value={selection?.id ?? ""} onChange={(event) => setSelected(event.target.value)}>
        <option value="" disabled>Effekt auswählen</option>
        {visible.map((effect) => <option key={effect.id} value={effect.id}>{effect.name} · {effect.category}</option>)}
      </MotionSelect>}
      <MotionButton disabled={context.busy || !selection} onClick={() => { void context.execute("effect.apply", { comp: context.comp, layers: [context.layer], effect: selected }); }}>Effekt anwenden</MotionButton>
    </>}
  </m.section>;
}
