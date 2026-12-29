import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Scene3dTemplateCard } from "./Scene3dTemplateCard";
import type { Scene3dProductCardProps } from "./types/scene3d";

export function Scene3dProductCard({ template, disabled, hasModel, onApply, onChooseModel }: Scene3dProductCardProps) {
  return <DropdownMenu>
    <DropdownMenuTrigger asChild><Scene3dTemplateCard template={template} disabled={disabled} /></DropdownMenuTrigger>
    <DropdownMenuContent align="start" className="min-w-44" data-density="compact">
      <DropdownMenuItem onSelect={onApply}>{hasModel ? "Ausgewähltes Modell" : "Beispiel"}</DropdownMenuItem>
      <DropdownMenuItem onSelect={onChooseModel}>Modell wählen …</DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>;
}
