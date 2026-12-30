import type { StudioStartingPointModel } from "../types/studio-starting-point";

export const STARTING_POINTS: readonly StudioStartingPointModel[] = [
  { picture: "type", title: "Motion-Video aus Text", text: "Mach ein Motion-Video, 15 Sekunden, 16:9.\nThema: \nAussage am Ende: " },
  { picture: "space", title: "3D-Szene bauen", text: "Bau eine 3D-Szene, 10 Sekunden, 16:9. Die Kamera fährt langsam um das Objekt, weiches Licht, am Ende steht der Titel im Bild.\nObjekt: \nTitel: " },
  { picture: "app", title: "App-Promo", text: "Mach ein Promo-Video für meine App, 20 Sekunden, 9:16. Bau die Oberfläche als bewegte Szene nach und zeig einen Vorteil nach dem anderen.\nApp: \nDrei Vorteile: \nAufruf am Ende: " },
  { picture: "speech", title: "Sprechvideo schneiden", text: "Schneide mein Sprechvideo: Pausen und Versprecher raus, Hochformat 9:16, Untertitel Wort für Wort und ein Titel am Anfang. Exportiere es danach." },
  { picture: "beat", title: "Clips im Takt der Musik", text: "Bau aus meinen Clips eine Montage im Takt der Musik, 30 Sekunden. Nimm von jedem Clip die beste Stelle." },
  { picture: "product", title: "Produkt vorstellen", text: "Mach ein Video, das mein Produkt vorstellt, 20 Sekunden, für Instagram.\nProdukt: \nDrei Vorteile: " },
];
const GAP = ": \n";

export function startedText(text: string, start: string) {
  const written = text.trim() !== "" && !STARTING_POINTS.some((point) => point.text === text);
  const gap = start.indexOf(GAP);
  return { insert: written ? `${start}\n` : start, replaced: written ? 0 : text.length, caret: gap < 0 ? start.length : gap + GAP.length - 1 };
}
