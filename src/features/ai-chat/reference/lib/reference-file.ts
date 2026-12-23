export const REFERENCE_EXTENSIONS = ["mp4", "mov", "m4v", "webm", "mkv", "avi", "gif", "webp", "png", "jpg", "jpeg"] as const;

export function isReferenceFile(path: string) {
  const extension = path.split(".").at(-1)?.toLowerCase();
  return REFERENCE_EXTENSIONS.some((known) => known === extension);
}

export function fileName(path: string) {
  return path.split(/[\\/]/).at(-1) ?? path;
}
