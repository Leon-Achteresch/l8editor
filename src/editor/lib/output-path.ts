export function isWindowsOutputPath(path: string) {
  return /^(?:[a-z]:[\\/]|\\\\)/i.test(path);
}

export function outputFolderPrefix(folder: string) {
  const path = folder.trim();
  if (!path.startsWith("/") && path.includes("\\")) return path.replace(/[\\/]+$/, "") + "\\";
  return path.replace(/\/+$/, "") + "/";
}
