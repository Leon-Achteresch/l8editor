import { guideAnchor } from "@/features/guide/lib/guide-anchors";
import { useContext } from "react";
import { createPortal } from "react-dom";
import { formatCommandShortcut } from "@/features/shell/lib/command-shortcut";
import { AppHeaderSlotContext } from "@/features/shell/lib/app-header-slot";
import { ArrowUpRight, Check, Redo2, Undo2 } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { Button } from "@/components/ui/button";
import type { EditorToolbarProps } from "./types/editor-toolbar";
import { isGuest, useCollabStore } from "@/features/collab/lib/collab-store";
import { useSharedProjectName } from "@/features/collab/hooks/use-shared-project-name";
import { CollabPeople } from "@/features/collab/lib/session-parts";
import { WhileCollaborating } from "@/features/collab/WhileCollaborating";
import { useExportActivityStore } from "@/stores/export-activity-store";
import { ExportActivity } from "./ExportActivity";
import { ENGINE_STATUS_LABELS } from "./lib/engine-status";

export function EditorToolbar({ name, onProjects, busy, connected = true, active, dirty, canUndo, canRedo, onUndo, onRedo, onExport, exportOpen = false, execute, layoutProfiles, history }: EditorToolbarProps) {
  const headerSlot = useContext(AppHeaderSlotContext);
  const status = busy ? "busy" : connected ? "ready" : "offline";
  const guest = useCollabStore(isGuest);
  const exporting = useExportActivityStore((state) => state.running);
  const sharedName = useSharedProjectName();
  const saved = connected && !dirty;
  const toolbar = <div className="editor-toolbar" role="group" aria-label="Projektaktionen">
    <nav aria-label="Projektpfad" className="editor-breadcrumb">
      <Button variant="ghost" size="sm" disabled={busy} onClick={onProjects}>Projekte</Button>
      <span className="editor-breadcrumb-divider" aria-hidden="true">/</span>
      <strong>{sharedName ? <bdi>{sharedName}</bdi> : name}</strong>
      <span className="engine-status" data-state={status} role="status"><i aria-hidden="true" /><span>{ENGINE_STATUS_LABELS[status]}</span></span>
      {guest ? <span className="editor-save flex items-center whitespace-nowrap">Speichert der Gastgeber</span> : execute && <Button className="editor-save" variant="ghost" size="sm" title={formatCommandShortcut("Cmd+S")} data-dirty={dirty ? "true" : undefined} disabled={busy || !dirty} onClick={() => { void execute("file.save"); }}>
        {saved && <Check size={12} aria-hidden="true" />}{saved ? "Gespeichert" : "Speichern"}
      </Button>}
    </nav>
    <div className="editor-toolbar-actions">
      <WhileCollaborating><CollabPeople /></WhileCollaborating>
      <div className="editor-history">
        <IconButton icon={<Undo2 size={15} />} title="Rückgängig" tooltip="Letzte Änderung rückgängig machen" disabled={busy || !canUndo} onClick={onUndo} />
        <IconButton icon={<Redo2 size={15} />} title="Wiederholen" tooltip="Letzte Änderung wiederholen" disabled={busy || !canRedo} onClick={onRedo} />
        {history}
      </div>
      {layoutProfiles}
      <Button variant="default" {...guideAnchor("header.export")} disabled={busy || !active} onClick={onExport}>{exporting ? <ExportActivity dialogOpen={exportOpen} /> : "Export"}<ArrowUpRight size={14} aria-hidden="true" /></Button>
    </div>
  </div>;
  return headerSlot ? createPortal(toolbar, headerSlot) : toolbar;
}
