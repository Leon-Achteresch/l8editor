export const PROJECT_EXTENSIONS: readonly string[] = ["ecproj", "ecprojx"];

export function isProjectFile(path: string): boolean {
  const name = path.toLowerCase();
  return PROJECT_EXTENSIONS.some((extension) => name.endsWith(`.${extension}`));
}
