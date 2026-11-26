export function isWindowsOutputPath(path: string) {
  return /^(?:[a-z]:[\\/]|\\\\)/i.test(path);
}

export function outputPathInput(path: string) {
  // A folder returned by the picker can end in a literal space.
  return path.startsWith("/") || isWindowsOutputPath(path) ? path : path.trim();
}

export function outputFolderPrefix(path: string) {
  if (!path.startsWith("/") && path.includes("\\")) return path.replace(/[\\/]+$/, "") + "\\";
  return path.replace(/\/+$/, "") + "/";
}
