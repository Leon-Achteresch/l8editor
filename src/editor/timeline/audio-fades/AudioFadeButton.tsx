import { useRef, useState } from "react";
import { AudioLines } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AudioFadeDialogBody } from "./AudioFadeDialogBody";
import type { AudioFadeButtonProps } from "./types/audio-fades";

export function AudioFadeButton(props: AudioFadeButtonProps) {
  const [open, setOpen] = useState(false);
  const [applying, setApplying] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  return <Dialog open={open} onOpenChange={(next) => { if (!applying) setOpen(next); }}>
    <IconButton ref={trigger} data-audio-fade="" icon={<AudioLines size={14} />} title="Audiofades bearbeiten"
      tooltip={props.configured ? "Eingestellte Clipfades prüfen und ändern" : "Fade-in und Fade-out am Clip einstellen"}
      disabled={props.disabled} size="icon-xs" variant={props.configured ? "secondary" : "ghost"}
      aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)} />
    <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-sm" showCloseButton={!applying} onCloseAutoFocus={(event) => {
      event.preventDefault();
      trigger.current?.focus();
    }}>
      <DialogHeader className="pr-7">
        <DialogTitle>Audiofades</DialogTitle>
        <DialogDescription className="break-words">{props.name} · Fades folgen den Clipgrenzen. Bei kurzen Clips werden sie proportional gekürzt.</DialogDescription>
      </DialogHeader>
      {open && <AudioFadeDialogBody target={props.target} execute={props.execute} disabled={props.disabled}
        onApplying={setApplying} close={() => setOpen(false)} />}
    </DialogContent>
  </Dialog>;
}
