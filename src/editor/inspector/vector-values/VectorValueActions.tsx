import { useDensity } from "@/hooks/use-density";
import { Copy, ClipboardPaste, MoreHorizontal } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { useVectorValueActions } from "./hooks/use-vector-value-actions";
import type { VectorValueActionsProps } from "./types/vector-values";
import "./vector-values.css";

export function VectorValueActions(props: VectorValueActionsProps) {
  const density = useDensity();
  const actions = useVectorValueActions(props);
  if (!actions.available) return <div className="property-actions">{props.children}</div>;
  const axes = props.property.type === "vec3" ? "XYZ" : "XY";
  return <div className="vector-value-actions">
    <div className="property-actions"><DropdownMenu>
      <DropdownMenuTrigger asChild><IconButton data-action="values" size="icon-xs" icon={<MoreHorizontal size={13}/>} title={`${props.property.name} Wertaktionen`} tooltip="Nur XY-/XYZ-Werte kopieren und einsetzen" disabled={props.context.busy}/></DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="vector-value-menu" data-density={density}>
        <DropdownMenuItem disabled={actions.disabled} onSelect={() => { void actions.run("copy"); }}><Copy size={14}/>{axes}-Wert kopieren</DropdownMenuItem>
        <DropdownMenuItem disabled={actions.disabled || !actions.compatible} onSelect={() => { void actions.run("paste"); }}><ClipboardPaste size={14}/>Nur Werte einsetzen</DropdownMenuItem>
        <DropdownMenuSeparator/>
        <DropdownMenuLabel className="vector-value-hint">{actions.snapshot ? `${actions.snapshot.name}: ${actions.snapshot.value.join(" · ")}` : "Keine kopierten Vektorwerte."}</DropdownMenuLabel>
        <p className="vector-value-hint">{props.dirty ? "Eingabe zuerst übernehmen." : actions.snapshot && !actions.compatible ? "Nur gleiche Dimension: XY zu XY, XYZ zu XYZ." : "Statisch oder am vorhandenen Keyframe. Vor Expressions; ohne Raum-/Einheitenumrechnung."}</p>
      </DropdownMenuContent>
    </DropdownMenu>{props.children}</div>
    {actions.feedback && <p className="vector-value-feedback" role={actions.feedback.error ? "alert" : "status"}>{actions.feedback.message}</p>}
  </div>;
}
