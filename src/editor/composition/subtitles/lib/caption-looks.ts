import type { EditorToolProps } from "../../../tools/types/editor-tool";
import type { CaptionLook } from "../types/caption-style";

export const CAPTION_LOOKS: CaptionLook[] = [
  { id: "clean", label: "Schlicht", fill: "#ffffff", shadow: true },
  { id: "outline", label: "Umrandet", fill: "#ffffff", stroke: "#000000", strokeWidth: 3 },
  { id: "bubble", label: "Blase", fill: "#ffffff", stroke: "#000000", strokeWidth: 9 },
  { id: "yellow", label: "Gelb", fill: "#ffd60a", stroke: "#000000", strokeWidth: 3 },
  { id: "loud", label: "Laut", fill: "#ffffff", stroke: "#000000", strokeWidth: 4, caps: true },
];

export function captionLayers(comp: EditorToolProps["comp"]) {
  return comp.layers.filter((layer) => layer.type === "Text" && layer.name.startsWith("Untertitel "));
}
