import { HANDOVER_EXTENSION, PROJECT_EXTENSIONS } from "./project-files";
import { projectCopyPath } from "./project-copy-path";
import { open, save } from "@tauri-apps/plugin-dialog";

const PROJECT_FILTERS = [{ name: "L8 Projekt", extensions: [...PROJECT_EXTENSIONS] }];
const OPEN_FILTERS = [{ name: "L8 Projekt", extensions: [...PROJECT_EXTENSIONS, HANDOVER_EXTENSION] }];
const XML_PROJECT_FILTERS = [{ name: "XML-Projekt", extensions: ["ecprojx"] }];
const FILE_COMMANDS = new Set(["file.open", "file.save", "file.saveAs", "file.saveCopy", "file.saveCopyAsXml", "file.import", "file.importMultiple", "file.exportLottie"]);

export function isFileDialogCommand(command: string) { return FILE_COMMANDS.has(command); }

export async function resolveFileCommand(command: string, params: Record<string, unknown>, projectPath?: string | null) {
  if (!isFileDialogCommand(command) || params.path || params.paths) return params;
  if (command === "file.save" && projectPath) return { ...params, path: projectPath };
  if (command === "file.open") {
    const path = await open({ title: "Projekt öffnen", filters: OPEN_FILTERS, multiple: false, directory: false });
    return path ? { ...params, path } : null;
  }
  if (command === "file.exportLottie") {
    const path = await save({ title: "Lottie exportieren", filters: [{ name: "Lottie", extensions: ["json", "lottie"] }], defaultPath: "Animation.json" });
    return path ? { ...params, path } : null;
  }
  if (command.startsWith("file.import")) {
    const paths = await open({ title: "Medien importieren", multiple: true, directory: false });
    return paths?.length ? { ...params, paths } : null;
  }
  if (command === "file.saveCopy" || command === "file.saveCopyAsXml") {
    const xml = command === "file.saveCopyAsXml";
    const extension = xml || projectPath?.toLowerCase().endsWith(".ecprojx") ? "ecprojx" : "ecproj";
    const path = await save({ title: xml ? "XML-Kopie speichern" : "Projektkopie speichern", filters: xml ? XML_PROJECT_FILTERS : PROJECT_FILTERS, defaultPath: projectCopyPath(projectPath, extension) });
    return path ? { ...params, path } : null;
  }
  const path = await save({ title: "Projekt speichern", filters: PROJECT_FILTERS, defaultPath: projectPath ?? "Unbenannt.ecproj" });
  return path ? { ...params, path } : null;
}
