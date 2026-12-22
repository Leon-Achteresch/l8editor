import { glossaryIdFor } from "@/components/glossary/lib/glossary";
import type { GlossaryId } from "@/components/glossary/types/glossary";

const EFFECT_PATH = "effects/";
const USER_NAMED_PATH = /(?:^|\/)(?:contents|masks|animators|selectors|motionTrackers|tracker)(?:#\d+)?\/[^/]+$/;

export const PROPERTY_LABELS: ReadonlyMap<string, string> = new Map(Object.entries({
  "Transform": "Transformieren", "Anchor Point": "Ankerpunkt", "Position": "Position", "Scale": "Skalierung", "Rotation": "Drehung",
  "X Rotation": "X-Drehung", "Y Rotation": "Y-Drehung", "Z Rotation": "Z-Drehung", "Orientation": "Ausrichtung im Raum",
  "Opacity": "Deckkraft", "X Position": "X-Position", "Y Position": "Y-Position", "Z Position": "Z-Position",
  "Time Remap": "Zeitverzerrung", "Effects": "Effekte", "Contents": "Inhalt", "Audio Levels": "Lautstärke",
  "Masks": "Masken", "Mask Path": "Maskenpfad", "Mask Feather": "Weiche Maskenkante", "Mask Opacity": "Maskendeckkraft",
  "Mask Expansion": "Maskenausdehnung", "Source Text": "Textinhalt", "Path Options": "Pfadoptionen", "More Options": "Weitere Optionen",
  "Grouping Alignment": "Gruppenausrichtung", "Animators": "Textanimatoren", "Tracking Amount": "Laufweite", "Line Spacing": "Zeilenabstand",
  "Size": "Größe", "Color": "Farbe", "Colors": "Farben", "Blend Mode": "Füllmethode", "Stroke Width": "Konturbreite",
  "Stroke Color": "Konturfarbe", "Stroke Opacity": "Konturdeckkraft", "Fill Color": "Füllfarbe", "Fill Opacity": "Fülldeckkraft",
  "Fill Rule": "Füllregel", "Roundness": "Eckenrundung", "Path": "Pfad", "Start Point": "Startpunkt", "End Point": "Endpunkt",
  "Start": "Anfang", "End": "Ende", "Offset": "Versatz", "Skew": "Neigung", "Skew Axis": "Neigungsachse", "Amount": "Stärke",
  "Angle": "Winkel", "Radius": "Radius", "Points": "Punkte", "Center": "Mittelpunkt", "Camera Options": "Kameraoptionen",
  "Zoom": "Kamerazoom", "Depth of Field": "Tiefenschärfe", "Focus Distance": "Fokusabstand", "Aperture": "Blendenöffnung",
  "Blur Level": "Unschärfe", "Point of Interest": "Blickpunkt", "Light Options": "Lichtoptionen", "Intensity": "Helligkeit",
  "Cone Angle": "Lichtkegel", "Cone Feather": "Weicher Kegelrand", "Casts Shadows": "Wirft Schatten",
  "Shadow Darkness": "Schattenstärke", "Shadow Diffusion": "Schattenweichheit", "Material Options": "Materialoptionen",
  "Accepts Shadows": "Nimmt Schatten an", "Accepts Lights": "Nimmt Licht an", "Geometry Options": "Geometrieoptionen",
}));

const TRANSLATED = new Set(PROPERTY_LABELS.values());

function hasEngineName(path: string): boolean {
  return !path.startsWith(EFFECT_PATH) && !USER_NAMED_PATH.test(path);
}

export function propertyLabel(path: string, name: string): string {
  return hasEngineName(path) ? PROPERTY_LABELS.get(name) ?? name : name;
}

export function propertyTerm(path: string, label: string): GlossaryId | null {
  return hasEngineName(path) && TRANSLATED.has(label) ? glossaryIdFor(label) ?? null : null;
}
