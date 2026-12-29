import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useWhatsNew } from "./hooks/use-whats-new";
import { ReleaseHistory } from "./ReleaseHistory";
import type { WhatsNewDialogProps } from "./types/whats-new";

export function WhatsNewDialog({ version }: WhatsNewDialogProps) {
  const { releases, open, close } = useWhatsNew(version);
  return <Dialog open={open} onOpenChange={(next) => { if (!next) close(); }}>
    <DialogContent size="md">
      <DialogHeader>
        <DialogTitle>Was ist neu</DialogTitle>
        <DialogDescription>l8editor wurde auf Version {version} aktualisiert.</DialogDescription>
      </DialogHeader>
      <ReleaseHistory releases={releases} />
      <DialogFooter>
        <DialogClose asChild><Button variant="default">Weiter</Button></DialogClose>
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}
