import { Camera, Crosshair, Lightbulb, Plus, Shapes, Square, Type } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { LayerCreationMenuProps } from "./types/layer-creation-menu";

const LAYERS = [
  { label: "Text", command: "layer.newText", icon: Type, params: { text: "Text" } },
  { label: "Farbfläche", command: "layer.newSolid", icon: Square, params: { color: "#7065ee" } },
  { label: "Form", command: "layer.newShape", icon: Shapes },
  { label: "Null", command: "layer.newNull", icon: Crosshair },
  { label: "Kamera", command: "layer.newCamera", icon: Camera },
  { label: "Licht", command: "layer.newLight", icon: Lightbulb },
] as const;

export function LayerCreationMenu({ busy, execute }: LayerCreationMenuProps) {
  return <DropdownMenu>
    <DropdownMenuTrigger asChild><Button size="xs" variant="ghost" disabled={busy}><Plus size={13} aria-hidden="true" />Neue Ebene</Button></DropdownMenuTrigger>
    <DropdownMenuContent align="start" data-density="compact">
      {LAYERS.map(({ label, command, icon: Icon, ...options }) => <DropdownMenuItem key={command} onSelect={() => { void execute(command, "params" in options ? options.params : {}); }}><Icon size={14} aria-hidden="true" />{label}</DropdownMenuItem>)}
    </DropdownMenuContent>
  </DropdownMenu>;
}
