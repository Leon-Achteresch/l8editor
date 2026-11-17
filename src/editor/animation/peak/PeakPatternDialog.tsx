import { useRef, useState } from "react";
import { Activity } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PeakPatternForm } from "./PeakPatternForm";
import type { PeakDialogProps } from "./types/peak-pattern";

export function PeakPatternDialog({ property, context, path, dirty }: PeakDialogProps) {
  const [open, setOpen] = useState(false);
  const [applying, setApplying] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const disabled = dirty || context.busy || context.locked || context.stretch <= 0
    || (context.selectedLayerCount !== undefined && context.selectedLayerCount !== 1)
    || context.projectGeneration === undefined || context.revision === undefined;

  return <Dialog open={open} onOpenChange={(next) => { if (!applying) setOpen(next); }}>
    <IconButton
      ref={trigger}
      data-peak-pattern=""
      size="icon-xs"
      icon={<Activity size={13} />}
      title={`Puls für ${property.name}`}
      tooltip="Start–Peak–End-Keyframes prüfen und setzen"
      aria-haspopup="dialog"
      aria-expanded={open}
      disabled={disabled}
      onClick={() => setOpen(true)}
    />
    <DialogContent
      className="peak-pattern-dialog sm:max-w-lg"
      showCloseButton={!applying}
      onCloseAutoFocus={(event) => {
        if (!trigger.current) return;
        event.preventDefault();
        trigger.current.focus();
      }}
    >
      <DialogHeader>
        <DialogTitle>Start–Peak–End</DialogTitle>
        <DialogDescription>{property.name} kehrt nach dem Ausschlag zum Wert am gerundeten Start zurück.</DialogDescription>
      </DialogHeader>
      <PeakPatternForm
        property={property}
        context={context}
        path={path}
        onApplying={setApplying}
        onClose={() => setOpen(false)}
      />
    </DialogContent>
  </Dialog>;
}
