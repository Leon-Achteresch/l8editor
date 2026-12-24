import { Plus, SquareDashedMousePointer } from "lucide-react";
import { GlossaryTerm } from "@/components/glossary/GlossaryTerm";
import { StudioSelect } from "@/components/interaction/StudioSelect";
import { Button } from "@/components/ui/button";
import { maskEditingKey, useMaskEditingStore } from "@/stores/mask-editing-store";
import { currentMatte, MATTE_KINDS } from "./lib/matte";
import type { MaskControlsProps } from "./types/mask-controls";
import "./mask-controls.css";

export function MaskControls({ context, hasMasks }: MaskControlsProps) {
  const editing = maskEditingKey(context.comp, context.layer);
  const shaping = useMaskEditingStore((state) => state.layer === editing);
  const setEditing = useMaskEditingStore((state) => state.setLayer);
  const addMask = async () => { if (await context.execute("layer.addMask", { layer: context.layer })) setEditing(editing); };
  const matte = currentMatte(context);
  const layers = [{ value: "", label: "Keine Ebene" }, ...(context.layers ?? []).filter((layer) => layer.id !== context.layer).map((layer) => ({ value: layer.id, label: layer.name }))];
  const setMatte = (layer: string, kind: string) => { void context.execute("layer.setTrackMatte", { layers: [context.layer], matte: layer ? Number(layer) : null, kind }); };
  return <div className="mask-controls">
    <div className="mask-actions">
      <Button size="sm" variant="secondary" disabled={context.busy} onClick={() => { void addMask(); }}><Plus size={12} aria-hidden="true" />Maske hinzufügen</Button>
      {hasMasks && <Button size="sm" variant="secondary" aria-pressed={shaping} disabled={context.locked || (context.selectedLayerCount ?? 1) !== 1} onClick={() => setEditing(shaping ? null : editing)}><SquareDashedMousePointer size={12} aria-hidden="true" />{shaping ? "Fertig" : "Im Bild formen"}</Button>}
    </div>
    <div className="mask-matte"><GlossaryTerm id="matte" side="left">Maskieren mit</GlossaryTerm>
      <StudioSelect aria-label="Maskieren mit" value={matte?.layer ?? ""} disabled={context.busy} options={layers} onValueChange={(layer) => setMatte(layer, matte?.kind ?? MATTE_KINDS[0].value)} />
    </div>
    {matte && <div className="mask-matte"><span>Sichtbar nach</span>
      <StudioSelect aria-label="Sichtbar nach" value={matte.kind} disabled={context.busy} options={MATTE_KINDS} onValueChange={(kind) => setMatte(String(matte.layer), kind)} />
    </div>}
  </div>;
}
