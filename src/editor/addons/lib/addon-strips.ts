const STRIPS = import.meta.glob<string>("../previews/*.webp", { eager: true, query: "?url", import: "default" });

export function addonStrip(id: string) {
  return STRIPS[`../previews/${id}.webp`];
}
