import { useState } from "react";
import { Puzzle } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { ADDONS } from "./lib/addon-registry";
import type { AddonsProps } from "./types/addons";
import "./addons.css";

export function AddonLauncher({ busy, execute }: AddonsProps) {
  const [open, setOpen] = useState(false);
  const [selectedId, setSelectedId] = useState(ADDONS[0]?.id);
  const selected = ADDONS.find((addon) => addon.id === selectedId) ?? ADDONS[0];
  const Tool = selected?.Tool;
  return <Dialog open={open} onOpenChange={(next) => { if (!busy) setOpen(next); }}>
    <span className="addons-launcher"><DialogTrigger asChild><IconButton disabled={busy} icon={<Puzzle size={15} />} title="Addons" tooltip="Zusätzliche Werkzeuge öffnen" size="icon-sm" /></DialogTrigger></span>
    <DialogContent className="addons-dialog" showCloseButton={!busy}>
      <DialogHeader><DialogTitle>Addons</DialogTitle><DialogDescription>Zusätzliche Werkzeuge für deine Timeline.</DialogDescription></DialogHeader>
      <div className="addons-workspace">
        <nav className="addons-catalog" aria-label="Verfügbare Addons">
          <span className="addons-catalog-label">Werkzeuge <small>{ADDONS.length}</small></span>
          {ADDONS.map((addon) => <Button key={addon.id} className="addons-catalog-item" variant={addon.id === selected?.id ? "secondary" : "ghost"} size="sm" aria-label={addon.name} aria-pressed={addon.id === selected?.id} disabled={busy} onClick={() => setSelectedId(addon.id)}><addon.Icon size={15} aria-hidden="true" /><span>{addon.name}<small>Generator</small></span></Button>)}
          <p>Direkt im Editor.<br />Ohne Installation.</p>
        </nav>
        {selected && Tool ? <section className="addons-detail" aria-label={selected.name}>
          <header><span className="addons-eyebrow">{selected.category}</span><h2>{selected.name}</h2><p>{selected.description}</p></header>
          <Tool key={selected.id} busy={busy} execute={execute} onCreated={() => setOpen(false)} />
        </section> : <p>Keine Addons verfügbar.</p>}
      </div>
    </DialogContent>
  </Dialog>;
}
