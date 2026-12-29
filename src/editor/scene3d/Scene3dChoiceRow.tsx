import { Button } from "@/components/ui/button";
import type { Scene3dChoiceRowProps } from "./types/scene3d";

export function Scene3dChoiceRow({ label, options, disabled, onChoose }: Scene3dChoiceRowProps) {
  return <div className="scene3d-choices" role="group" aria-label={label}>
    {options.map((option) => <Button key={option.id} size="xs" variant="ghost" disabled={disabled} onClick={() => onChoose(option.id)}>
      {option.image && <img src={option.image} alt="" className="scene3d-swatch" />}{option.label}
    </Button>)}
  </div>;
}
