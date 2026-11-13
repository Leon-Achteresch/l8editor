import { useContext } from "react";
import { createPortal } from "react-dom";
import { AppHeaderSlotContext } from "@/features/shell/lib/app-header-slot";
import { Keyboard, ArrowUpRight, ChevronRight, Plus, Redo2, Save, Undo2 } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { Button } from "@/components/ui/button";
import type { EditorToolbarProps } from "./types/editor-toolbar";
import { AddonLauncher } from "../addons/AddonLauncher";

export function EditorToolbar({ name, onProjects, busy, active, dirty, canUndo, canRedo, onCreate, onUndo, onRedo, onShortcuts, onExport, execute }: EditorToolbarProps) {
  const headerSlot = useContext(AppHeaderSlotContext);
  const toolbar = <div className="editor-toolbar" role="group" aria-label="Projektaktionen">
    <nav aria-label="Projektpfad" className="editor-breadcrumb"><Button variant="ghost" size="sm" disabled={busy} onClick={onProjects}>Projekte</Button><ChevronRight size={13} aria-hidden="true" /><strong>{name}</strong></nav>
    <div className="editor-toolbar-actions">
      {execute && <AddonLauncher busy={busy} execute={execute} />}
      <IconButton icon={<Keyboard size={15} />} title="Tastaturbefehle" tooltip="After-Effects-Tastaturbelegung durchsuchen" onClick={onShortcuts} disabled={!onShortcuts} />
      {execute && <IconButton icon={<Save size={15} />} title="Speichern" tooltip="Cmd/Strg + S · Projekt speichern" disabled={busy || !dirty} onClick={() => { void execute("file.save"); }} />}
      <div className="editor-history">
        <IconButton icon={<Undo2 size={15} />} title="Rückgängig" tooltip="Letzte Änderung rückgängig machen" disabled={busy || !canUndo} onClick={onUndo} />
        <IconButton icon={<Redo2 size={15} />} title="Wiederholen" tooltip="Letzte Änderung wiederholen" disabled={busy || !canRedo} onClick={onRedo} />
      </div>
      <Button variant="secondary" disabled={busy} onClick={onCreate}><Plus size={14} aria-hidden="true" />Komposition</Button>
      <Button variant="default" disabled={busy || !active} onClick={onExport}>Export<ArrowUpRight size={14} aria-hidden="true" /></Button>
    </div>
  </div>;
  return headerSlot ? createPortal(toolbar, headerSlot) : toolbar;
}
