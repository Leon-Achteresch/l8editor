import { z } from "zod";
import names from "./effect-names.json";

const EFFECT_NAMES = new Map(Object.entries(z.record(z.string(), z.tuple([z.string(), z.string()])).parse(names)));
const GERMAN_NAMES = new Map([...EFFECT_NAMES.values()].map(([german, original]) => [original.toLowerCase(), german]));
const PRESET_SEPARATOR = " · ";
const CATEGORY_NAMES = new Map([
  ["3D Channel", "3D-Kanal"], ["Audio", "Audio"], ["Blur & Sharpen", "Unschärfe & Schärfe"], ["Channel", "Kanäle"],
  ["Color Correction", "Farbe"], ["Distort", "Verzerren"], ["Expression Controls", "Regler"], ["Generate", "Erzeugen"],
  ["Immersive Video", "360° Video"], ["Keying", "Freistellen"], ["Matte", "Masken"], ["Noise & Grain", "Rauschen & Korn"],
  ["Obsolete", "Veraltet"], ["Paint", "Malen"], ["Perspective", "Perspektive"], ["Simulation", "Simulation"],
  ["Stylize", "Stil"], ["Text", "Text"], ["Time", "Zeit"], ["Transition", "Blenden"], ["Utility", "Hilfsmittel"],
]);

export function effectGroupLabel(id: string, name: string): string {
  const [german, original] = EFFECT_NAMES.get(id) ?? [];
  if (!german || !original) return name;
  const separator = name.lastIndexOf(PRESET_SEPARATOR);
  const prefix = separator < 0 ? 0 : separator + PRESET_SEPARATOR.length;
  const own = name.slice(prefix);
  const number = own.slice(original.length);
  return own.startsWith(original) && /^(?: \d+)?$/.test(number) ? `${name.slice(0, prefix)}${german}${number}` : name;
}

export function germanEffectName(original: string) {
  return GERMAN_NAMES.get(original.toLowerCase()) ?? original;
}

export function germanEffect(id: string, name: string, category: string, keywords = "") {
  const [german] = EFFECT_NAMES.get(id) ?? [name];
  return { name: german, original: name, category: CATEGORY_NAMES.get(category) ?? category, keywords: `${keywords} ${category}` };
}
