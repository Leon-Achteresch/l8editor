import { useRef, useState } from "react";
import { Link2 } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { BrandColorForm } from "./BrandColorForm";
import "./brand-color.css";
import type { BrandColorBindingProps } from "./types/brand-color";

export function BrandColorBinding(props: BrandColorBindingProps) {
  const { property, context, dirty } = props;
  const [open, setOpen] = useState(false);
  const [applying, setApplying] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const disabled = dirty || context.busy || context.locked || context.selectedLayerCount !== 1
    || context.projectGeneration === undefined || context.revision === undefined;
  return <Dialog open={open} onOpenChange={(next) => { if (!applying) setOpen(next); }}>
    <IconButton data-brand-color="" ref={trigger} size="icon-xs" icon={<Link2 size={13} />} title={`${property.name} mit Markenfarbe verknüpfen`}
      tooltip="Ein Color Control als Farbrolle wählen" disabled={disabled} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)} />
    <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-sm" showCloseButton={!applying} onCloseAutoFocus={(event) => {
      if (!trigger.current) return;
      event.preventDefault();
      trigger.current.focus();
    }}>
      <DialogHeader className="pr-7">
        <DialogTitle>Markenfarbe verknüpfen</DialogTitle>
        <DialogDescription>Das Color Control steuert den RGB-Wert dieser Formfarbe.</DialogDescription>
      </DialogHeader>
      {open && <BrandColorForm {...props} onApplying={setApplying} onClose={() => setOpen(false)} />}
    </DialogContent>
  </Dialog>;
}
