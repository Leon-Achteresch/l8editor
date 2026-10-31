import { open, save } from "@tauri-apps/plugin-dialog";

const PROJECT_FILTERS = [{ name: "L8 Projekt", extensions: ["ecproj"] }];
const FILE_COMMANDS = new Set(["file.open", "file.save", "file.saveAs", "file.import", "file.importMultiple"]);

export function isFileDialogCommand(command: string) { return FILE_COMMANDS.has(command); }

export async function resolveFileCommand(command: string, params: Record<string, unknown>, projectPath?: string | null) {
  if (!isFileDialogCommand(command) || params.path || params.paths) return params;
  if (command === "file.save" && projectPath) return { ...params, path: projectPath };
  if (command === "file.open") {
    const path = await open({ title: "Projekt öffnen", filters: PROJECT_FILTERS, multiple: false, directory: false });
    return path ? { ...params, path } : null;
  }
  if (command.startsWith("file.import")) {
    const paths = await open({ title: "Medien importieren", multiple: true, directory: false });
    return paths?.length ? { ...params, paths } : null;
  }
  const path = await save({ title: "Projekt speichern", filters: PROJECT_FILTERS, defaultPath: projectPath ?? "Unbenannt.ecproj" });
  return path ? { ...params, path } : null;
}
