import { useState } from "react";
import { StudioSelect } from "@/components/interaction/StudioSelect";
import { GlossaryTerm } from "@/components/glossary/GlossaryTerm";
import { ToolDialog } from "../tools/ToolDialog";
import { useToolAction } from "../tools/hooks/use-tool-action";
import type { EditorToolProps } from "../tools/types/editor-tool";
import { useSoundQuery } from "./hooks/use-sound-query";
import { soundClips } from "./lib/sound-clips";
import { formatGain, formatLoudness, LOUDNESS_PEAK_LIMIT, loudnessPlan, readLoudness } from "./lib/sound-readings";

const TARGETS = [
  { value: "-14", label: "YouTube, Instagram, TikTok" },
  { value: "-16", label: "Podcast" },
  { value: "-23", label: "Fernsehen" },
];

export function LoudnessDialog({ comp, project, busy, execute, onClose }: EditorToolProps) {
  const clips = soundClips(comp);
  const selected = clips.filter((clip) => project.selectedLayers.includes(clip.id) && !clip.switches?.locked).map((clip) => clip.id);
  const [scope, setScope] = useState(selected.length ? "selection" : "comp");
  const [target, setTarget] = useState(TARGETS[0].value);
  const action = useToolAction();
  const params = { comp: comp.id, ...(scope === "selection" ? { layers: selected } : {}) };
  const reading = useSoundQuery("audio.loudness", clips.length ? params : null, readLoudness);
  const plan = reading.data ? loudnessPlan(reading.data, Number(target)) : null;
  const many = scope === "selection" && selected.length > 1;
  const note = reading.loading ? "Lautheit wird gemessen …"
    : reading.data && !plan ? "Hier ist nichts laut genug zum Messen."
    : reading.data?.integrated != null && plan
      ? many ? `Zusammen jetzt ${formatLoudness(reading.data.integrated)}. Jeder Clip wird einzeln angeglichen.`
      : `Jetzt ${formatLoudness(reading.data.integrated)} · danach ${formatLoudness(plan.after)} (${formatGain(plan.gain)})${plan.limited ? ". Mehr geht nicht, ohne dass laute Stellen verzerren." : ""}`
    : undefined;
  const submit = () => action.run(async (active) => {
    if (!await execute("audio.normalize", { ...params, target: Number(target), peak: LOUDNESS_PEAK_LIMIT })) throw new Error("Die Lautheit konnte nicht angeglichen werden.");
    if (active()) onClose();
  }, "Die Lautheit konnte nicht angeglichen werden.");
  return <ToolDialog title="Lautheit angleichen" description="Bringt den Ton auf die Lautstärke, die Plattformen erwarten." submit="Angleichen" pendingLabel="Wird angeglichen …"
    pending={action.pending} disabled={busy || !plan} error={action.error ?? reading.error ?? (clips.length ? null : "In dieser Komposition ist kein Ton.")} note={note} onSubmit={() => void submit()} onClose={onClose}>
    <fieldset className="studio-fields" disabled={action.pending}>
      <label className="studio-field" data-wide>Bereich
        <StudioSelect aria-label="Bereich" value={scope} disabled={action.pending} onValueChange={setScope} options={[
          { value: "comp", label: "Ganzes Video" }, { value: "selection", label: selected.length === 1 ? "Ausgewählter Clip" : `Auswahl (${selected.length} Clips)`, disabled: !selected.length },
        ]} />
      </label>
      <label className="studio-field" data-wide><GlossaryTerm id="loudness">Ziel</GlossaryTerm>
        <StudioSelect aria-label="Ziel" value={target} disabled={action.pending} onValueChange={setTarget} options={TARGETS.map((item) => ({ ...item, label: `${item.label} · ${item.value.replace("-", "−")} LUFS` }))} />
      </label>
    </fieldset>
  </ToolDialog>;
}
