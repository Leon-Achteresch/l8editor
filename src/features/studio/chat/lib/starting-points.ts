import { Captions, Clapperboard, Music, Sparkles } from "lucide-react";

export const STARTING_POINTS = [
  { icon: Sparkles, title: "Motion-Video aus Text", text: "Mach ein Motion-Video, 15 Sekunden, 16:9.\nThema: \nAussage am Ende: " },
  { icon: Captions, title: "Sprechvideo schneiden", text: "Schneide mein Sprechvideo: Pausen und Versprecher raus, Hochformat 9:16, Untertitel Wort für Wort und ein Titel am Anfang. Exportiere es danach." },
  { icon: Music, title: "Clips im Takt der Musik", text: "Bau aus meinen Clips eine Montage im Takt der Musik, 30 Sekunden. Nimm von jedem Clip die beste Stelle." },
  { icon: Clapperboard, title: "Produkt vorstellen", text: "Mach ein Video, das mein Produkt vorstellt, 20 Sekunden, für Instagram.\nProdukt: \nDrei Vorteile: " },
] as const;
const GAP = ": \n";

export function startedText(text: string, start: string) {
  const written = text.trim() !== "" && !STARTING_POINTS.some((point) => point.text === text);
  const gap = start.indexOf(GAP);
  return { insert: written ? `${start}\n` : start, replaced: written ? 0 : text.length, caret: gap < 0 ? start.length : gap + GAP.length - 1 };
}
