export function fileName(path: string) {
  return path.split(/[\\/]/).at(-1) ?? path;
}
