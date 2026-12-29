import { useState } from "react";
import { StudioSelect } from "@/components/interaction/StudioSelect";
import { ToolDialog } from "../../tools/ToolDialog";
import { useToolAction } from "../../tools/hooks/use-tool-action";
import type { EditorToolProps } from "../../tools/types/editor-tool";
import { ReframeFormatOption } from "./ReframeFormatOption";
import { otherFormats } from "./lib/reframe-formats";
import "./reframe.css";

const FILLS = [{ value: "crop", label: "Rahmen füllen, Rand abschneiden" }, { value: "blur", label: "Ganz zeigen, Rand unscharf" }, { value: "fit", label: "Ganz zeigen, Rand leer" }];
const FAILURE = "Die neuen Formate konnten nicht erstellt werden.";

export function ReframeDialog({ comp, busy, execute, onClose }: EditorToolProps) {
  const formats = otherFormats(comp.width, comp.height);
  const [chosen, setChosen] = useState<string[]>([formats[0].id]);
  const [fill, setFill] = useState("crop");
  const [focus, setFocus] = useState("0.5");
  const action = useToolAction();
  const focusLabels = comp.width >= comp.height ? ["Links", "Mitte", "Rechts"] : ["Oben", "Mitte", "Unten"];
  const submit = () => action.run(async (active) => {
    if (!await execute("comp.reframe", { comp: comp.id, formats: chosen, fill, ...(fill === "crop" ? { focus: Number(focus) } : {}) })) throw new Error(FAILURE);
    if (active()) onClose();
  }, FAILURE);
  return <ToolDialog title="In andere Formate übertragen" description={`Erstellt aus „${comp.name}“ neue Kompositionen. Texte bleiben im Bild, das Original bleibt unverändert.`} size="md"
    submit={chosen.length > 1 ? `${chosen.length} Formate erstellen` : "Format erstellen"} pendingLabel="Wird erstellt …"
    pending={action.pending} disabled={busy || !chosen.length} error={action.error} onSubmit={() => void submit()} onClose={onClose}>
    <div className="reframe-formats" role="group" aria-label="Formate">
      {formats.map((format) => <ReframeFormatOption key={format.id} format={format} selected={chosen.includes(format.id)} disabled={action.pending}
        onToggle={(id) => setChosen((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id])} />)}
    </div>
    <fieldset className="studio-fields" disabled={action.pending}>
      <label className="studio-field">Bilder und Videos<StudioSelect aria-label="Bilder und Videos" value={fill} disabled={action.pending} onValueChange={setFill} options={FILLS} /></label>
      {fill === "crop" && <label className="studio-field">Wichtig ist<StudioSelect aria-label="Wichtig ist" value={focus} disabled={action.pending} onValueChange={setFocus}
        options={["0", "0.5", "1"].map((value, index) => ({ value, label: focusLabels[index] }))} /></label>}
    </fieldset>
  </ToolDialog>;
}
