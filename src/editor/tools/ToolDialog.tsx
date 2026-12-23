import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { ToolDialogProps } from "./types/editor-tool";
import "./choice-card.css";

export function ToolDialog({ title, description, submit, pendingLabel, pending, disabled, error, note, size = "sm", onSubmit, onClose, children }: ToolDialogProps) {
  return <Dialog open onOpenChange={(open) => { if (!open && !pending) onClose(); }}>
    <DialogContent size={size} showCloseButton={!pending}>
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
      </DialogHeader>
      <form className="studio-form" onSubmit={(event) => { event.preventDefault(); if (!disabled && !pending) onSubmit(); }}>
        {children}
        <DialogFooter>
          {error && <p role="alert" className="studio-error">{error}</p>}
          {note && !error && <p className="studio-note" role="status">{note}</p>}
          <Button type="button" variant="outline" disabled={pending} onClick={onClose}>Abbrechen</Button>
          <Button type="submit" disabled={disabled || pending}>{pending ? pendingLabel ?? submit : submit}</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>;
}
