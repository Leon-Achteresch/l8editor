import { StudioSelect } from "@/components/interaction/StudioSelect";
import type { StudioCompositionSelectProps } from "./types/studio-preview";

export function StudioCompositionSelect({ videos, scenes, comp, disabled, onOpen }: StudioCompositionSelectProps) {
  return <div className="studio-composition-select" title={[...videos, ...scenes].find((item) => item.id === comp)?.name}>
    <StudioSelect aria-label="Video oder Szene" value={comp} disabled={disabled} onValueChange={(id) => onOpen(Number(id))}
      options={[...videos.map(({ id, name }) => ({ value: id, label: name })), ...scenes.map(({ id, name }) => ({ value: id, label: <span className="studio-scene-option">{name}</span> }))]} />
  </div>;
}
