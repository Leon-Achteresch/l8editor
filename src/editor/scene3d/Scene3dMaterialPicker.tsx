import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Scene3dChoiceRow } from "./Scene3dChoiceRow";
import { DEFAULT_MATERIAL_COLOR, SCENE3D_MATERIALS } from "./lib/scene3d-options";
import type { Scene3dMaterialPickerProps } from "./types/scene3d";

export function Scene3dMaterialPicker({ disabled, hasModel, onMaterial, onColor }: Scene3dMaterialPickerProps) {
  const [color, setColor] = useState(DEFAULT_MATERIAL_COLOR);
  return <>
    <Scene3dChoiceRow label="Material" options={SCENE3D_MATERIALS} disabled={disabled}
      onChoose={(id) => { const material = SCENE3D_MATERIALS.find((item) => item.id === id); if (material) onMaterial(material.id); }} />
    <div className="scene3d-color">
      <Input type="color" aria-label="Materialfarbe" value={color} disabled={disabled} onChange={(event) => setColor(event.target.value)} />
      <Button size="xs" variant="ghost" disabled={disabled} onClick={() => onColor(color)}>Farbe anwenden</Button>
      {hasModel && <Button size="xs" variant="ghost" disabled={disabled} onClick={() => onMaterial("original")}>Original</Button>}
    </div>
  </>;
}
