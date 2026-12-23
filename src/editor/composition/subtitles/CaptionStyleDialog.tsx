import { useState } from "react";
import { StudioSelect } from "@/components/interaction/StudioSelect";
import { ToolDialog } from "../../tools/ToolDialog";
import { useToolAction } from "../../tools/hooks/use-tool-action";
import type { EditorToolProps } from "../../tools/types/editor-tool";
import { CaptionLookButton } from "./CaptionLookButton";
import { CAPTION_LOOKS, captionLayers } from "./lib/caption-looks";
import "./caption-style.css";

const SIZES = [{ value: "small", label: "Klein" }, { value: "medium", label: "Mittel" }, { value: "large", label: "Groß" }];
const POSITIONS = [{ value: "bottom", label: "Unten" }, { value: "middle", label: "Mitte" }, { value: "top", label: "Oben" }];
const FAILURE = "Die Untertitel konnten nicht gestaltet werden.";

export function CaptionStyleDialog({ comp, project, busy, execute, onClose }: EditorToolProps) {
  const captions = captionLayers(comp);
  const selected = comp.layers.filter((layer) => layer.type === "Text" && project.selectedLayers.includes(layer.id));
  const [scope, setScope] = useState(captions.length ? "all" : "selection");
  const [look, setLook] = useState(CAPTION_LOOKS[1].id);
  const [size, setSize] = useState("medium");
  const [position, setPosition] = useState("bottom");
  const action = useToolAction();
  const count = scope === "all" ? captions.length : selected.length;
  const submit = () => action.run(async (active) => {
    if (!await execute("text.captionStyle", { comp: comp.id, style: look, size, position, ...(scope === "selection" ? { layers: selected.map((layer) => layer.id) } : {}) })) throw new Error(FAILURE);
    if (active()) onClose();
  }, FAILURE);
  return <ToolDialog title="Untertitel gestalten" description="Gibt allen Untertiteln auf einmal denselben Look." submit={count === 1 ? "Untertitel gestalten" : `${count} Untertitel gestalten`} size="md" pendingLabel="Wird gestaltet …"
    pending={action.pending} disabled={busy || !count} error={action.error ?? (captions.length || selected.length ? null : "Hier sind noch keine Untertitel. Importiere sie im Reiter „Komposition“.")} onSubmit={() => void submit()} onClose={onClose}>
    <div className="caption-looks" role="group" aria-label="Look">
      {CAPTION_LOOKS.map((item) => <CaptionLookButton key={item.id} look={item} selected={item.id === look} disabled={action.pending} onSelect={setLook} />)}
    </div>
    <fieldset className="studio-fields" disabled={action.pending}>
      <label className="studio-field">Größe<StudioSelect aria-label="Größe" value={size} disabled={action.pending} onValueChange={setSize} options={SIZES} /></label>
      <label className="studio-field">Platz im Bild<StudioSelect aria-label="Platz im Bild" value={position} disabled={action.pending} onValueChange={setPosition} options={POSITIONS} /></label>
      <label className="studio-field" data-wide>Gilt für<StudioSelect aria-label="Gilt für" value={scope} disabled={action.pending} onValueChange={setScope} options={[
        { value: "all", label: `Alle Untertitel (${captions.length})`, disabled: !captions.length }, { value: "selection", label: `Ausgewählte Texte (${selected.length})`, disabled: !selected.length },
      ]} /></label>
    </fieldset>
  </ToolDialog>;
}
