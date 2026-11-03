export function projectCopyPath(path: string | null | undefined, extension: "ecproj" | "ecprojx"): string {
  const base = (path ?? "Unbenannt").replace(/\.(?:ecprojx?|xml)$/i, "");
  return `${base} Kopie.${extension}`;
}
