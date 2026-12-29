export function cacheFolders(folder: string) {
  const separator = folder.includes("\\") ? "\\" : "/";
  const inside = (name: string) => folder && `${folder.replace(/[\\/]+$/, "")}${separator}${name}`;
  return { "disk.diskCacheFolder": folder, "disk.mediaCacheFolder": inside("Media Cache"), "disk.conformedMediaFolder": inside("Conformed Audio") };
}
