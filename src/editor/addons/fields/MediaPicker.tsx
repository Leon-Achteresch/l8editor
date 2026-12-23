import { ImagePlus, Import } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ProjectThumbnail } from "../../project/ProjectThumbnail";
import { pictures } from "../lib/pictures";
import type { AddonMediaPickerProps } from "../types/addons";

export function MediaPicker({ label, items, chosen, disabled, onPick, onImport }: AddonMediaPickerProps) {
  const shown = pictures(items);
  return <Popover>
    <PopoverTrigger asChild><Button type="button" variant="outline" size="sm" className="addon-media-add" aria-label={`${label} auswählen`} disabled={disabled}><ImagePlus size={14} aria-hidden="true" />Auswählen</Button></PopoverTrigger>
    <PopoverContent align="start" className="addon-media-picker">
      {shown.length > 0 ? <ul aria-label="Medien im Projekt">
        {shown.map((item) => <li key={item.id}><Button type="button" variant="ghost" aria-label={item.name} aria-pressed={chosen.includes(item.id)} onClick={() => onPick(item.id)}><ProjectThumbnail item={item} /><span>{item.name}</span></Button></li>)}
      </ul> : <p className="studio-note">Noch keine Bilder oder Videos im Projekt.</p>}
      <Button type="button" variant="secondary" size="sm" onClick={onImport}><Import size={14} aria-hidden="true" />Von der Festplatte …</Button>
    </PopoverContent>
  </Popover>;
}
