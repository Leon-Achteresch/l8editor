import { Button } from "@/components/ui/button";
import type { Scene3dTemplateCardProps } from "./types/scene3d";

export function Scene3dTemplateCard({ template, disabled, onApply, ...trigger }: Scene3dTemplateCardProps) {
  return <Button {...trigger} variant="ghost" className="scene3d-template" disabled={disabled} title={template.hint} onClick={onApply}>
    <span className="scene3d-stage"><img src={template.image} alt="" /></span>
    <span>{template.label}</span>
  </Button>;
}
