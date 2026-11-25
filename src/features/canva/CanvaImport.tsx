import { isTauri } from "@tauri-apps/api/core";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { CanvaBrowser } from "./CanvaBrowser";
import type { CanvaBrowserProps } from "./types/canva";
import "./canva.css";

export function CanvaImport(props: CanvaBrowserProps) {
  const [open, setOpen] = useState(false);
  return <><Button size="sm" variant="ghost" disabled={props.busy} onClick={() => setOpen(true)}>Canva …</Button><Dialog open={open} onOpenChange={setOpen}><DialogContent className="canva-dialog"><DialogHeader><DialogTitle>Aus Canva importieren</DialogTitle><DialogDescription>Eigene Designs als Bild, Video oder Dokument übernehmen.</DialogDescription></DialogHeader>{open && (isTauri() ? <CanvaBrowser {...props} /> : <p>Canva ist in der Desktop-App verfügbar.</p>)}</DialogContent></Dialog></>;
}
