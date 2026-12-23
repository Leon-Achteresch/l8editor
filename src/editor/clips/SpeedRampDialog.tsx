import { useState } from "react";
import { ToolDialog } from "../tools/ToolDialog";
import { useToolAction } from "../tools/hooks/use-tool-action";
import type { EditorToolProps } from "../tools/types/editor-tool";
import { formatSeconds } from "../sound/lib/sound-readings";
import { SpeedPresetButton } from "./SpeedPresetButton";
import { rampedSeconds, SPEED_PRESETS } from "./lib/speed-presets";
import "./clip-tools.css";

const FAILURE = "Die Tempokurve konnte nicht gesetzt werden.";

export function SpeedRampDialog({ comp, project, busy, execute, onClose }: EditorToolProps) {
  const clips = comp.layers.filter((layer) => project.selectedLayers.includes(layer.id) && ["Footage", "Composition"].includes(layer.type) && !layer.switches?.locked);
  const [preset, setPreset] = useState(SPEED_PRESETS[0].id);
  const action = useToolAction();
  const chosen = SPEED_PRESETS.find((item) => item.id === preset) ?? SPEED_PRESETS[0];
  const only = clips.length === 1 && clips[0].stretch === 100 && !clips[0].timeRemapped ? clips[0].out - clips[0].in : null;
  const note = !clips.length ? "Wähle zuerst ein Video, einen Ton oder eine Unterkomposition aus."
    : only === null ? "Dahinter liegende Clips rücken nach." : `${formatSeconds(only)} werden zu ${formatSeconds(rampedSeconds(chosen.points, only))}. Dahinter liegende Clips rücken nach.`;
  const submit = () => action.run(async (active) => {
    if (!await execute("clip.speedRamp", { comp: comp.id, layers: clips.map((clip) => clip.id), preset })) throw new Error(FAILURE);
    if (active()) onClose();
  }, FAILURE);
  return <ToolDialog title="Tempokurve" description="Der Clip wird fließend schneller und langsamer. Der Inhalt bleibt vollständig." submit="Anwenden" pending={action.pending} disabled={busy || !clips.length}
    size="md" error={action.error} note={note} onSubmit={() => void submit()} onClose={onClose}>
    <div className="speed-presets" role="group" aria-label="Verlauf der Geschwindigkeit">
      {SPEED_PRESETS.map((item) => <SpeedPresetButton key={item.id} preset={item} selected={item.id === preset} disabled={action.pending} onSelect={setPreset} />)}
    </div>
  </ToolDialog>;
}
