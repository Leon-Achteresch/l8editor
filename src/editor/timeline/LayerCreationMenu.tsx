import { guideAnchor } from "@/features/guide/lib/guide-anchors";
import { GlossaryTerm } from "@/components/glossary/GlossaryTerm";
import { useDensity } from "@/hooks/use-density";
import { Camera, Crosshair, Lightbulb, Plus, Shapes, Square, Type, WandSparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useState } from "react";
import { newTextLength } from "../lib/new-text-length";
import { VectorizeDialog } from "./VectorizeDialog";
import type { LayerCreationMenuProps } from "./types/layer-creation-menu";

const LAYERS = [
  { label: "Text", command: "layer.newText", icon: Type, guide: "timeline.add.text", params: { text: "Text" } },
  { label: "Farbfläche", command: "layer.newSolid", icon: Square, guide: "timeline.add.solid", params: { color: "#7065ee" } },
  { label: "Form", command: "layer.newShape", icon: Shapes, guide: "timeline.add.shape" },
  { label: "Null-Objekt", command: "layer.newNull", icon: Crosshair },
  { label: "Kamera", command: "layer.newCamera", icon: Camera },
  { label: "Licht", command: "layer.newLight", icon: Lightbulb },
] as const;

export function LayerCreationMenu({ busy, execute, comp, layer }: LayerCreationMenuProps) {
  const [open, setOpen] = useState(false);
  const density = useDensity();
  const [vectorizeOpen, setVectorizeOpen] = useState(false);
  return <>
    <DropdownMenu open={open} onOpenChange={setOpen}>
    <DropdownMenuTrigger asChild><Button size="xs" variant="ghost" {...guideAnchor("timeline.add")} disabled={busy}><Plus size={13} aria-hidden="true" />Neue Ebene</Button></DropdownMenuTrigger>
    <DropdownMenuContent align="start" className="min-w-48" data-density={density} onKeyDown={(event) => { if (event.key === "Escape") setOpen(false); }}>
      {LAYERS.map(({ label, command, icon: Icon, ...options }) => <DropdownMenuItem key={command} {...guideAnchor("guide" in options ? options.guide : undefined)} onSelect={() => { void execute(command, { ...("params" in options && options.params), ...(command === "layer.newText" && newTextLength()) }); }}><Icon size={14} aria-hidden="true" /><GlossaryTerm side="right">{label}</GlossaryTerm></DropdownMenuItem>)}
      {comp && layer && !layer.audioOnly && ["Footage", "Composition"].includes(layer.type) && <DropdownMenuItem disabled={busy} onSelect={() => setVectorizeOpen(true)}><WandSparkles size={14} aria-hidden="true" />Bild vektorisieren …</DropdownMenuItem>}
    </DropdownMenuContent>
    </DropdownMenu>
    {comp && layer && <VectorizeDialog comp={comp} layer={layer} busy={busy} execute={execute} open={vectorizeOpen} onOpenChange={setVectorizeOpen} />}
  </>;
}
