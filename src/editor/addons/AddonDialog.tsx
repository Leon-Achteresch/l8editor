import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AddonForm } from "./AddonForm";
import { useAddonState } from "./hooks/use-addon-state";
import type { AddonDialogProps } from "./types/addons";
import "./addons.css";

export function AddonDialog(props: AddonDialogProps) {
  const { addon, state, error } = useAddonState(props.target);
  const ready = Boolean(error || (addon && state));
  return <Dialog open={ready} onOpenChange={(open) => { if (!open) props.onClose(); }}>
    <DialogContent size="lg" className="addon-dialog">
      <DialogHeader>
        <DialogTitle>{addon?.name ?? "Add-on"}</DialogTitle>
        <DialogDescription>{addon?.description ?? "Bitte schließen und noch einmal öffnen."}</DialogDescription>
      </DialogHeader>
      {error && <p role="alert" className="studio-error">{error}</p>}
      {addon && state && <AddonForm {...props} addon={addon} state={state} />}
    </DialogContent>
  </Dialog>;
}
