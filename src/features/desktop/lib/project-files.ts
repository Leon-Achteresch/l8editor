export const PROJECT_EXTENSIONS: readonly string[] = ["ecproj", "ecprojx"];
export const HANDOVER_EXTENSION = "l8pack";

function hasExtension(path: string, extensions: readonly string[]): boolean {
  const name = path.toLowerCase();
  return extensions.some((extension) => name.endsWith(`.${extension}`));
}

export function isHandoverPackage(path: string): boolean {
  return hasExtension(path, [HANDOVER_EXTENSION]);
}

export function isProjectFile(path: string): boolean {
  return hasExtension(path, [...PROJECT_EXTENSIONS, HANDOVER_EXTENSION]);
}
