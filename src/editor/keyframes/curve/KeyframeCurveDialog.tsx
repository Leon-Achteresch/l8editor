import { useState } from "react";
import { StudioSelect } from "@/components/interaction/StudioSelect";
import { Input } from "@/components/ui/input";
import { ToolDialog } from "../../tools/ToolDialog";
import { useToolAction } from "../../tools/hooks/use-tool-action";
import type { EditorToolProps } from "../../tools/types/editor-tool";
import { KeyframeCurvePreview } from "./KeyframeCurvePreview";
import { curveCommand, curvePath, EASY_EASE_INFLUENCE } from "./lib/keyframe-curve";
import type { KeyframeCurve, KeyframeCurveKind } from "./types/keyframe-curve";
import "../assist/keyframe-assist.css";

const FAILURE = "Die Kurve konnte nicht gesetzt werden.";
const KINDS: { value: KeyframeCurveKind; label: string }[] = [{ value: "soft", label: "Weich" }, { value: "linear", label: "Linear" }, { value: "hold", label: "Halten" }];

export function KeyframeCurveDialog({ project, busy, execute, onClose }: EditorToolProps) {
  const [curve, setCurve] = useState<KeyframeCurve>({ kind: "soft", leave: EASY_EASE_INFLUENCE, arrive: EASY_EASE_INFLUENCE });
  const action = useToolAction();
  const change = curveCommand(curve);
  const count = project.selectedKeys?.length ?? 0;
  const note = !count ? "Wähle zuerst Keyframes in der Timeline aus." : change ? `Gilt für ${count} ${count === 1 ? "Keyframe" : "Keyframes"}.` : "Werte über 0 bis 100 % eingeben.";
  const submit = () => action.run(async (active) => {
    if (!change || !await execute(change.command, change.params)) throw new Error(FAILURE);
    if (active()) onClose();
  }, FAILURE);
  return <ToolDialog title="Keyframe-Kurve" description="Je höher der Wert, desto sanfter startet oder endet die Bewegung." submit="Anwenden" pending={action.pending} disabled={busy || !count || !change}
    size="sm" error={action.error} note={note} onSubmit={() => void submit()} onClose={onClose}>
    <KeyframeCurvePreview path={curvePath(curve)} />
    <div className="studio-fields">
      <label className="studio-field">Verlauf
        <StudioSelect aria-label="Verlauf" value={curve.kind} options={KINDS} onValueChange={(value) => setCurve((current) => ({ ...current, kind: KINDS.find((kind) => kind.value === value)?.value ?? current.kind }))} />
      </label>
      {curve.kind === "soft" && <>
        <label className="studio-field">Sanft starten (%)
          <Input type="number" step="any" min="0" max="100" value={curve.leave} onChange={(event) => setCurve({ ...curve, leave: event.target.value })} />
        </label>
        <label className="studio-field">Sanft ankommen (%)
          <Input type="number" step="any" min="0" max="100" value={curve.arrive} onChange={(event) => setCurve({ ...curve, arrive: event.target.value })} />
        </label>
      </>}
    </div>
  </ToolDialog>;
}
