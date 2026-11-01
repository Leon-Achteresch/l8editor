import type { TooltipVariant } from "../types/tooltip-variant";

export const tooltipVariants: TooltipVariant[] = [
  { id: "compact", name: "Kompakt", summary: "Ein Titel. Sofort erfasst." },
  { id: "studio", name: "Studio", summary: "Vertraute Oberfläche mit einer kurzen Erklärung.", description: "Exportiert die aktive Komposition als Video." },
  { id: "shortcut", name: "Shortcut", summary: "Aktion und Tastenkürzel auf einen Blick.", shortcut: "⌘ E" },
  { id: "context", name: "Kontext", summary: "Mehr Orientierung für komplexe Aktionen.", description: "Exportiert die aktive Komposition als Video.", shortcut: "⌘ E", context: "AKTIVE KOMPOSITION · 1920 × 1080" },
];
