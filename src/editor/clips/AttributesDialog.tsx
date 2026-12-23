import { useState } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { ToolDialog } from "../tools/ToolDialog";
import { useToolAction } from "../tools/hooks/use-tool-action";
import type { EditorToolProps } from "../tools/types/editor-tool";
import type { ClipAttribute } from "./types/clip-tools";
import "./clip-tools.css";

const ATTRIBUTES: { id: ClipAttribute; label: string }[] = [
  { id: "transform", label: "Position, Größe und Drehung" }, { id: "opacity", label: "Deckkraft" }, { id: "blend", label: "Füllmethode" },
  { id: "effects", label: "Effekte" }, { id: "masks", label: "Masken" }, { id: "styles", label: "Ebenenstile" }, { id: "audio", label: "Lautstärke" },
];
const FAILURE = "Die Attribute konnten nicht eingefügt werden.";

export function AttributesDialog({ comp, project, busy, execute, onClose }: EditorToolProps) {
  const [chosen, setChosen] = useState<ClipAttribute[]>(ATTRIBUTES.map((item) => item.id));
  const action = useToolAction();
  const count = project.selectedLayers.length;
  const submit = () => action.run(async (active) => {
    if (!await execute("clip.pasteAttributes", { comp: comp.id, layers: project.selectedLayers, attributes: chosen })) throw new Error(FAILURE);
    if (active()) onClose();
  }, FAILURE);
  return <ToolDialog title="Attribute einfügen" description="Überträgt das Aussehen des kopierten Clips. Inhalt und Länge bleiben." submit={count === 1 ? "In Clip einfügen" : `In ${count} Clips einfügen`}
    pending={action.pending} disabled={busy || !count || !chosen.length} error={action.error} onSubmit={() => void submit()} onClose={onClose}>
    <fieldset className="clip-attributes" disabled={action.pending} aria-label="Attribute">
      {ATTRIBUTES.map(({ id, label }) => <label key={id} className="studio-confirm">
        <Checkbox checked={chosen.includes(id)} disabled={action.pending} onCheckedChange={(checked) => setChosen((current) => checked === true ? [...current, id] : current.filter((item) => item !== id))} />{label}
      </label>)}
    </fieldset>
  </ToolDialog>;
}
