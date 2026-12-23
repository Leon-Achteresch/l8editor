import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { engineCall } from "../lib/engine";
import type { EditorToolProps } from "../tools/types/editor-tool";
import { CompareView } from "./CompareView";
import { readComparison } from "./lib/color-state";
import "./color-panel.css";

export function CompareDialog({ comp, project, onClose }: EditorToolProps) {
  const pictures = useQuery({
    queryKey: ["engine", "color-compare", comp.id, project.time, project.selectedLayers],
    queryFn: async () => readComparison(await engineCall("color.compare", { comp: comp.id, layers: project.selectedLayers, time: project.time })),
    retry: false, refetchOnWindowFocus: false, gcTime: 0,
  });
  return <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
    <DialogContent size="lg">
      <DialogHeader>
        <DialogTitle>Vorher und nachher</DialogTitle>
        <DialogDescription>Links ohne, rechts mit Farbkorrektur. Ziehe die Linie zum Vergleichen.</DialogDescription>
      </DialogHeader>
      {pictures.data ? <CompareView {...pictures.data} /> : pictures.isError ? <p role="alert" className="studio-error">Der Vergleich konnte nicht erstellt werden.</p> : <p className="studio-note" role="status">Vergleich wird gerendert …</p>}
      <DialogFooter><Button variant="outline" onClick={onClose}>Schließen</Button></DialogFooter>
    </DialogContent>
  </Dialog>;
}
