import { Aperture, Blend, Clapperboard, Contrast, Droplets, Haze, Move, Palette, ScanLine, Sparkles, WandSparkles, Waves } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { LibraryEntry } from "../types/effect-library";

export function libraryIcon(entry: LibraryEntry): LucideIcon {
  const category = entry.category.toLowerCase();
  if (category.includes("blur")) return Haze;
  if (category.includes("color")) return Palette;
  if (category.includes("distort")) return Waves;
  if (category.includes("noise") || category.includes("grain")) return Clapperboard;
  if (category.includes("channel")) return Contrast;
  if (category.includes("transition")) return Blend;
  if (category.includes("background")) return Droplets;
  if (category.includes("behavior")) return Move;
  if (category.includes("generate")) return Aperture;
  if (category.includes("keying")) return ScanLine;
  return entry.kind === "preset" ? WandSparkles : Sparkles;
}
