import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import type { StudioSheetImageProps } from "./types/studio-chat-props";

export function StudioSheetImage({ image, label }: StudioSheetImageProps) {
  const [open, setOpen] = useState(false);
  const source = `data:image/png;base64,${image}`;
  return <>
    <Button variant="ghost" className="studio-sheet" aria-label={`${label} groß zeigen`} onClick={() => setOpen(true)}><img src={source} alt="" /></Button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="studio-sheet-dialog" aria-describedby={undefined}>
        <DialogTitle>{label}</DialogTitle>
        <img src={source} alt={label} />
      </DialogContent>
    </Dialog>
  </>;
}
