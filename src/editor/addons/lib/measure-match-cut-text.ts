import type { MeasureText } from "../types/text-match-cut";

export function createMatchCutMeasure(): MeasureText {
  const context = document.createElement("canvas").getContext("2d");
  if (!context) throw new Error("Die Textvorschau ist hier nicht verfügbar.");
  return (text, font, size) => {
    context.font = `${size}px "${font}"`;
    context.fontKerning = "none";
    return context.measureText(text).width;
  };
}
