import type { ClipMenuEntry } from "../../clips/types/clip-menu";
import type { KeyframeMenuTarget } from "../types/keyframe-menu";
import { markerKeySchema } from "./keyframe-marquee";

export function keyframeMenuTarget(element: Element): KeyframeMenuTarget | null {
  const marker = element.closest<HTMLElement>("[data-key]");
  if (!marker?.dataset.key) return null;
  return { key: markerKeySchema.parse(JSON.parse(marker.dataset.key)), selected: marker.getAttribute("aria-pressed") === "true" };
}

export function keyframeMenuEntries(): ClipMenuEntry[][] {
  return [
    [{ command: "keys.copy", label: "Kopieren" }, { command: "keys.paste", label: "Am Abspielkopf einfügen" }],
    [
      { command: "keys.easyEase", params: {}, label: "Weich" },
      { command: "keys.interpolation", params: { interpolation: "linear" }, label: "Linear" },
      { command: "keys.interpolation", params: { interpolation: "hold" }, label: "Halten" },
      { command: "keys.velocity", label: "Kurve …" },
    ],
    [{ command: "keys.delete", label: "Löschen", danger: true }],
  ];
}
