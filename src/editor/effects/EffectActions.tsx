import { useDensity } from "@/hooks/use-density";
import { Copy, Save, MoreHorizontal, RotateCcw, Trash2 } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useSaveEffectValues } from "./hooks/use-save-effect-values";
import { useEffectActions } from "./hooks/use-effect-actions";
import type { EffectActionsProps } from "./types/effect-actions";
import "./effect-actions.css";

export function EffectActions(props: EffectActionsProps) {
  const density = useDensity();
  const { run, disabled, error } = useEffectActions(props);
  const saving = useSaveEffectValues(props);
  return <div className="effect-actions">
    <DropdownMenu>
      <DropdownMenuTrigger asChild><IconButton icon={<MoreHorizontal size={14} />} title={`${props.effect.name} bearbeiten`} tooltip="Startwerte speichern, Effekt zurücksetzen, duplizieren oder entfernen" size="icon-xs" disabled={disabled || saving.pending} /></DropdownMenuTrigger>
      <DropdownMenuContent align="end" data-density={density} className="min-w-56">
        <DropdownMenuItem title="Werte am Abspielkopf vor Expressions, ohne Keyframes" disabled={disabled || saving.pending} onSelect={() => { void saving.saveValues(); }}><Save size={14} aria-hidden="true" />Startwerte speichern …</DropdownMenuItem>
        <DropdownMenuItem disabled={disabled || saving.pending} onSelect={() => { void run("effect.reset"); }}><RotateCcw size={14} aria-hidden="true" />Zurücksetzen</DropdownMenuItem>
        <DropdownMenuItem disabled={disabled || saving.pending} onSelect={() => { void run("effect.duplicate"); }}><Copy size={14} aria-hidden="true" />Duplizieren</DropdownMenuItem>
        <DropdownMenuItem disabled={disabled || saving.pending} onSelect={() => { void run("effect.remove"); }}><Trash2 size={14} aria-hidden="true" />Entfernen</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
    {saving.feedback && <p className={saving.feedback.error ? "effect-actions-error" : "effect-actions-message"} role={saving.feedback.error ? "alert" : "status"}>{saving.feedback.message}</p>}
    {error && <p className="effect-actions-error" role="alert">{error}</p>}
  </div>;
}
