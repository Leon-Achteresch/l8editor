import type { LibraryEntry, LibraryLayer } from "../types/effect-library";

const RULES = {
  text: { types: ["Text"], needs: "Nur für Text." },
  shape: { types: ["Shape"], needs: "Nur für Formen." },
  picture: { types: ["Footage", "Composition", "Solid"], needs: "Nur für Bilder, Videos und Flächen." },
  graphic: { types: ["Text", "Shape", "Solid"], needs: "Nur für Text, Formen und Flächen." },
};

export function addsLayer({ motion }: LibraryEntry) {
  return motion?.applies === "comp";
}

export function layerMisfit(entry: LibraryEntry, layers: LibraryLayer[]): string | null {
  if (addsLayer(entry) || !layers.length) return null;
  if (layers.some((layer) => layer.switches?.locked)) return "Die Ebene ist gesperrt.";
  const { motion } = entry;
  if (!motion) return null;
  if (layers.some((layer) => layer.audioOnly || layer.type === "Light")) return "Nur für Ebenen mit Bild.";
  if (motion.applies === "any" || motion.applies === "comp") return null;
  const { types, needs } = RULES[motion.applies];
  return layers.every((layer) => types.includes(layer.type)) ? null : needs;
}
