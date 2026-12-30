import { Check, Palette, Pencil, Trash2 } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { Button } from "@/components/ui/button";
import type { StudioStyleItemProps } from "./types/studio-styles";

export function StudioStyleItem({ style, used, onUse, onEdit, onRemove }: StudioStyleItemProps) {
  const { name, description, image, builtin } = style;
  return <li className="studio-style" data-used={used || undefined}>
    <Button variant="ghost" className="studio-style-use" aria-pressed={used} onClick={onUse}>
      {image ? <img src={image} alt="" /> : <span className="studio-style-blank"><Palette size={16} aria-hidden="true" /></span>}
      <span className="studio-style-text"><strong>{name}</strong><small>{description}</small></span>
      {used && <Check aria-hidden="true" />}
    </Button>
    {!builtin && <span className="studio-style-actions">
      <IconButton icon={<Pencil size={13} />} title={`${name} bearbeiten`} tooltip="Bearbeiten" size="icon-sm" onClick={onEdit} />
      <IconButton icon={<Trash2 size={13} />} title={`${name} löschen`} tooltip="Löschen" size="icon-sm" onClick={onRemove} />
    </span>}
  </li>;
}
