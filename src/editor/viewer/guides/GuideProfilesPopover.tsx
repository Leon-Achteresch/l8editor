import { useState } from "react";
import { ScanLine } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { GuideProfileLibrary } from "./GuideProfileLibrary";
import type { GuideProfilesProps } from "./types/guide-profiles";
import "./guide-profiles.css";

export function GuideProfilesPopover(props: GuideProfilesProps) {
  const [open, setOpen] = useState(false);
  return <Popover open={open} onOpenChange={setOpen}>
    <PopoverTrigger asChild><IconButton className="guide-profiles-trigger" size="icon-sm" icon={<ScanLine size={15} />} term="safeArea" title="Schutzbereiche" tooltip="Hilfslinien als Profil speichern und einfügen" disabled={props.busy} /></PopoverTrigger>
    <PopoverContent align="end" collisionPadding={12} aria-label="Schutzbereichsprofile" className="guide-profiles-popover">
      <strong>Schutzbereichsprofile</strong>
      {open && <GuideProfileLibrary key={`${props.generation}:${props.target.id}:${props.revision}`} {...props} />}
    </PopoverContent>
  </Popover>;
}
