import { useContext, useEffect } from "react";
import { ProjectMenuRegistrationContext } from "@/features/shell/lib/project-menu-context";
import { focusWorkspaceSection } from "@/features/shell/lib/workspace-navigation";
import type { ProjectMenuOptions } from "../types/project-menu";
import { isTauri } from "@tauri-apps/api/core";

export function useProjectMenu({ busy, active, path, execute, onRequest, onShortcuts, onExport }: ProjectMenuOptions) {
  const register = useContext(ProjectMenuRegistrationContext);
  useEffect(() => {
    if (!register) return;
    const requestFile = (command: string, label: string) => {
      if (isTauri()) { void execute(command); return; }
      onRequest({ key: command, command, label, scope: "Projekt", keys: [] });
    };
    register([
      { id: "new", label: "Neue Komposition", disabled: busy, onSelect: () => { void execute("comp.new", { name: "Composition", width: 1280, height: 720, frameRate: 30, duration: 5 }); } },
      { id: "open", label: "Projekt öffnen …", disabled: busy, onSelect: () => requestFile("file.open", "Projekt öffnen") },
      { id: "save", label: "Speichern", disabled: busy, onSelect: () => { if (path) void execute("file.save"); else requestFile("file.save", "Projekt speichern"); } },
      { id: "saveAs", label: "Speichern unter …", disabled: busy, onSelect: () => requestFile("file.saveAs", "Speichern unter") },
      { id: "import", label: "Medium importieren …", disabled: busy, onSelect: () => requestFile("file.import", "Medium importieren") },
      { id: "export", label: "Export …", disabled: busy || !active, onSelect: onExport ?? (() => focusWorkspaceSection(".export-panel")) },
      { id: "demo", label: "Demo öffnen", disabled: busy, onSelect: () => { void execute("file.openDemoProject"); } },
      { id: "shortcuts", label: "Tastaturbefehle", onSelect: onShortcuts },
    ]);
    return () => register([]);
  }, [register, busy, active, path, execute, onRequest, onShortcuts, onExport]);
}
