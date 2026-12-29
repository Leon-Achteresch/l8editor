import { addonSchema } from "../lib/addon-catalog";

const FORMAT = { id: "format", kind: "choice", label: "Format", default: "fit", choices: [["fit", "Im Video"], ["9:16", "9:16"], ["16:9", "16:9"]] };

export const HIGHLIGHT = addonSchema.parse({
  id: "highlight", name: "Text-Highlight", category: "Text", description: "Ein Marker läuft durch den Text.", keywords: ["marker", "hervorheben"], span: "own",
  fields: [
    { id: "text", kind: "longText", label: "Text", required: true, max: 4000, default: "Hallo Welt" },
    { id: "color", kind: "color", label: "Farbe", default: "#ffd84a" },
    { id: "startSpeed", kind: "number", label: "Tempo am Anfang", unit: "Wörter/s", default: 2, min: 0.5, max: 12, step: 0.5 },
    { id: "trail", kind: "toggle", label: "Markierung stehen lassen", default: false, more: true },
    { id: "background", kind: "color", label: "Hintergrund", default: "#16161d", more: true, newOnly: true },
    FORMAT,
  ],
});

export const POLL = addonSchema.parse({
  id: "poll", name: "Abstimmung", category: "Mitmachen", description: "Eine Frage mit Antworten.", keywords: ["umfrage"], span: "own",
  fields: [
    { id: "options", kind: "list", label: "Antworten", required: true, minItems: 2, maxItems: 3, itemLabel: "Antwort", default: [],
      columns: [{ id: "text", kind: "text", label: "Antwort", required: true, max: 60, default: "" }, { id: "share", kind: "number", label: "Stimmen", default: 0, min: 0, max: 100 }] },
    FORMAT,
  ],
});

export const ZOOM = {
  id: "zoom", name: "Detail-Zoom", category: "Bilder", description: "Fährt auf eine Stelle zu.", keywords: ["lupe"], span: "own",
  fields: [{ id: "picture", kind: "media", label: "Bild", required: true }, FORMAT],
};

export const PLAN = { width: 1080, height: 1920, frames: 4, rate: 2, shown: "all", duration: 2, start: 3, over: 0, safe: [0.1, 0.1, 0.9, 0.8], notes: [], missing: [] };
