import { Copy, MoreHorizontal, RotateCcw, Trash2 } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useEffectActions } from "./hooks/use-effect-actions";
import type { EffectActionsProps } from "./types/effect-actions";
import "./effect-actions.css";

export function EffectActions(props: EffectActionsProps) {
  const { run, disabled, error } = useEffectActions(props);
  return <div className="effect-actions">
    <DropdownMenu>
      <DropdownMenuTrigger asChild><IconButton icon={<MoreHorizontal size={14} />} title={`${props.effect.name} bearbeiten`} tooltip="Effekt zurücksetzen, duplizieren oder entfernen" size="icon-xs" disabled={disabled} /></DropdownMenuTrigger>
      <DropdownMenuContent align="end" data-density="compact">
        <DropdownMenuItem disabled={disabled} onSelect={() => { void run("effect.reset"); }}><RotateCcw size={14} aria-hidden="true" />Zurücksetzen</DropdownMenuItem>
        <DropdownMenuItem disabled={disabled} onSelect={() => { void run("effect.duplicate"); }}><Copy size={14} aria-hidden="true" />Duplizieren</DropdownMenuItem>
        <DropdownMenuItem disabled={disabled} onSelect={() => { void run("effect.remove"); }}><Trash2 size={14} aria-hidden="true" />Entfernen</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
    {error && <p className="effect-actions-error" role="alert">{error}</p>}
  </div>;
}
