import { useState } from "react";
import { Copy, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { EditorToolProps } from "../tools/types/editor-tool";
import { MarkerRow } from "./MarkerRow";
import { isBeatMarker, youtubeChapters } from "./lib/chapters";
import "./markers.css";

export function MarkersDialog({ comp, busy, execute, onClose }: EditorToolProps) {
  const all = comp.markers ?? [];
  const markers = all.filter((marker) => !isBeatMarker(marker));
  const beats = all.length - markers.length;
  const chapters = youtubeChapters(markers, comp.duration);
  const [copied, setCopied] = useState<"yes" | "failed" | null>(null);
  const copy = async () => {
    try { await navigator.clipboard.writeText(chapters.text); setCopied("yes"); }
    catch { setCopied("failed"); }
  };
  const status = copied === "yes" ? `${chapters.count} Kapitel kopiert. Füge sie in die YouTube-Beschreibung ein.` : copied === "failed" ? "Kopieren ist nicht möglich. Markiere den Text von Hand." : chapters.problem;
  return <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
    <DialogContent size="sm">
      <DialogHeader>
        <DialogTitle>Marker und Kapitel</DialogTitle>
        <DialogDescription>Benannte Marker werden zu Kapiteln für YouTube. Doppelklick auf einen Marker in der Timeline ändert Name und Farbe.</DialogDescription>
      </DialogHeader>
      {markers.length ? <ul className="marker-list studio-scroll" aria-label="Marker">{markers.map((marker) => <MarkerRow key={`${marker.index}:${marker.time}`} marker={marker} frameRate={comp.frameRate} disabled={busy}
        onJump={(target) => { void execute("time.set", { comp: comp.id, time: target.time }); }} />)}</ul> : <p className="studio-note">{beats ? "Noch keine Marker außer dem Takt." : "Noch keine Marker."}</p>}
      {chapters.text && <pre className="studio-code" aria-label="Kapitel für YouTube">{chapters.text}</pre>}
      {status && <p className="studio-note" role="status">{status}</p>}
      <DialogFooter>
        <Button variant="outline" disabled={busy} onClick={() => { void execute("comp.addMarker", { comp: comp.id }); }}><Plus size={14} aria-hidden="true" />Marker am Abspielkopf</Button>
        <Button disabled={!chapters.text} onClick={() => void copy()}><Copy size={14} aria-hidden="true" />Kapitel kopieren</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}
