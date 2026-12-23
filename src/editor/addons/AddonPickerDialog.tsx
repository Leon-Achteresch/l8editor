import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { LazyAddonsPanel } from "./LazyAddonsPanel";
import type { AddonPickerDialogProps } from "./types/addons";

export function AddonPickerDialog({ open, onOpenChange, onOpen }: AddonPickerDialogProps) {
  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent size="lg" className="addon-picker">
      <DialogHeader>
        <DialogTitle>Add-ons</DialogTitle>
        <DialogDescription>Such dir ein fertiges Element aus. Daraus wird ein neues Video.</DialogDescription>
      </DialogHeader>
      <LazyAddonsPanel active={open} onOpen={onOpen} />
    </DialogContent>
  </Dialog>;
}
