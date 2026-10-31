import { useContext } from "react";
import { createPortal } from "react-dom";
import { AppHeaderSlotContext } from "@/features/shell/lib/app-header-slot";
import { Keyboard, ArrowUpRight, ChevronRight, Plus, Redo2, Undo2 } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { MotionButton } from "@/components/interaction/MotionButton";
import type { EditorToolbarProps } from "./types/editor-toolbar";
import { EditorMenubar } from "./EditorMenubar";

export function EditorToolbar({ name, busy, active, canUndo, canRedo, onCreate, onDemo, onUndo, onRedo, onShortcuts, onExport, menu }: EditorToolbarProps) {
  const headerSlot = useContext(AppHeaderSlotContext);
  const toolbar = <div className="editor-toolbar" role="group" aria-label="Projektaktionen">
    {menu && <EditorMenubar {...menu} />}
    <nav aria-label="Projektpfad" className="editor-breadcrumb"><span>Arbeitsbereich</span><ChevronRight size={13} aria-hidden="true" /><strong>{name}</strong></nav>
    <div className="editor-toolbar-actions">
      <IconButton icon={<Keyboard size={15} />} title="Tastaturbefehle" tooltip="After-Effects-Tastaturbelegung durchsuchen" onClick={onShortcuts} disabled={!onShortcuts} />
      <div className="editor-history">
        <IconButton icon={<Undo2 size={15} />} title="Rückgängig" tooltip="Letzte Änderung rückgängig machen" disabled={busy || !canUndo} onClick={onUndo} />
        <IconButton icon={<Redo2 size={15} />} title="Wiederholen" tooltip="Letzte Änderung wiederholen" disabled={busy || !canRedo} onClick={onRedo} />
      </div>
      <MotionButton variant="ghost" disabled={busy} onClick={onDemo}>Demo öffnen</MotionButton>
      <MotionButton disabled={busy} onClick={onCreate}><Plus size={14} aria-hidden="true" />Komposition</MotionButton>
      <MotionButton variant="primary" disabled={busy || !active} onClick={onExport}>Export<ArrowUpRight size={14} aria-hidden="true" /></MotionButton>
    </div>
  </div>;
  return headerSlot ? createPortal(toolbar, headerSlot) : toolbar;
}
