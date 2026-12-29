const KEY = "l8editor:last-export-folder";

export function lastExportFolder() {
  try { return localStorage.getItem(KEY) ?? ""; }
  catch { return ""; }
}

export function rememberExportFolder(folder: string) {
  try { localStorage.setItem(KEY, folder); }
  catch { return; }
}
