import { X } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { ProjectThumbnail } from "../../project/ProjectThumbnail";
import { MediaPicker } from "./MediaPicker";
import type { AddonFieldProps } from "../types/addons";

export function MediaField({ field, value, items, disabled, onChange, onImport }: AddonFieldProps) {
  const many = field.kind === "mediaList";
  const chosen: number[] = Array.isArray(value) ? value : typeof value === "number" ? [value] : [];
  const pictures = chosen.flatMap((id, position) => items.filter((item) => item.id === id).map((item) => ({ item, position })));
  const full = many && chosen.length >= (field.maxItems ?? Infinity);
  const remove = (position: number) => onChange(many ? chosen.filter((_, index) => index !== position) : null);
  return <div className="studio-field" data-wide={many || undefined}>
    <span aria-hidden="true">{field.label}</span>
    <div className="addon-media" role="group" aria-label={field.label}>
      {pictures.map(({ item, position }) => <span key={`${item.id}-${position}`} className="addon-media-item">
        <ProjectThumbnail item={item} /><span title={item.name}>{item.name}</span>
        <IconButton icon={<X />} title={`${item.name} entfernen`} tooltip={`${item.name} entfernen`} size="icon-xs" disabled={disabled} onClick={() => remove(position)} />
      </span>)}
      {(many || pictures.length === 0) && !full && <MediaPicker label={field.label} items={items} chosen={chosen} disabled={disabled} onImport={onImport} onPick={(id) => onChange(many ? [...chosen, id] : id)} />}
    </div>
  </div>;
}
