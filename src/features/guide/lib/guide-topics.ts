import { EDITOR_COMMAND_LABELS } from "@/editor/lib/editor-command-labels";
import { FIRST_STEPS_COMMAND } from "./first-steps";
import type { Guide, GuideDraft, GuideGoal, GuideStep, GuideTopic } from "../types/guide";
import type { GuideWorld } from "../types/guide-run";
import { propertyPath } from "./guide-anchors";
import { goalMet, isAlreadyAnimated } from "./guide-goals";
import { formatNumber } from "./guide-hints";
import { findProperty, numbers } from "./guide-values";

const FALLBACK = { width: 1920, height: 1080, duration: 5, frameRate: 30 };
const FLIGHT_SECONDS = 2;
const FLIGHT_SHARE = 0.4;
const FADE_OUT_SECONDS = 0.8;
const LATER_SHARE = 0.4;
const FULL_OPACITY = 100;
const FADE_IN: GuideGoal = { kind: "preset", preset: "fade", direction: "in" };

const NEW_PROJECT: GuideStep = { text: "Leg ein Projekt an. Darin entsteht dein Video.", anchor: "welcome.new", done: { kind: "comp" } };
const NEW_TEXT: GuideStep = { text: "Klick auf „Neue Ebene“ und dann auf „Text“. Eine Ebene ist ein Element in deinem Video.", anchor: "timeline.add.text", done: { kind: "addLayer", layer: "text" } };
const WRITE_TEXT: GuideStep = { text: "Schreib hier deinen eigenen Text und klick auf den Haken.", anchor: "property.text", done: { kind: "text", text: "Mein erster Titel" } };
const TO_START: GuideStep = { text: "Klick auf „Erster Frame“. Damit springst du an den Anfang des Videos.", anchor: "preview.start", done: { kind: "time", at: 0 } };
const PLAY: GuideStep = { text: "Klick auf „Vorschau wiedergeben“ und schau dir das Ergebnis an.", anchor: "preview.play", done: { kind: "play" } };
const REPLAY: GuideStep[] = [{ ...TO_START, text: "Klick wieder auf „Erster Frame“, damit du die ganze Bewegung siehst." }, PLAY];
const EXPORT: GuideStep[] = [
  { text: "Klick auf „Export“, um eine Videodatei zu machen.", anchor: "header.export", done: { kind: "open", anchor: "export.start" } },
  { text: "Klick auf „Komposition exportieren“. Das fertige Video liegt danach in deinem Ordner.", anchor: "export.start", done: { kind: "export" } },
];

function frame(world: GuideWorld) {
  return world.comp ?? FALLBACK;
}

function tenth(seconds: number) {
  return Math.floor(seconds * 10 + 1e-6) / 10;
}

function spoken(seconds: number) {
  return `${formatNumber(seconds)} ${seconds === 1 ? "Sekunde" : "Sekunden"}`;
}

function onComp(world: GuideWorld, title: string, steps: GuideStep[]): GuideDraft {
  return world.comp ? { title, steps } : { title, steps: [NEW_PROJECT, ...steps], provisional: true };
}

function mainLayer({ comp, selected }: GuideWorld) {
  const layers = comp?.layers ?? [];
  return layers.find((layer) => layer.id === selected[0]) ?? layers.find((layer) => layer.type === "Text") ?? layers[0] ?? null;
}

function onLayer(world: GuideWorld, title: string, steps: GuideStep[]): GuideDraft {
  const layer = mainLayer(world);
  if (!layer) return onComp(world, title, [NEW_TEXT, ...steps]);
  if (layer.id === world.selected[0]) return { title, layer: layer.id, steps };
  const select: GuideStep = { text: `Klick in der Timeline auf die Ebene „${layer.name}“.`, anchor: "timeline.layer", done: { kind: "select" } };
  return { title, layer: layer.id, steps: [select, ...steps], provisional: true };
}

function visible(world: GuideWorld) {
  const { duration, frameRate } = frame(world);
  const layer = mainLayer(world);
  const start = Math.ceil(Math.max(0, layer?.in ?? 0) * 10 - 1e-6) / 10;
  const end = Math.min(duration, layer?.out ?? duration);
  return { start, end, length: end - start, duration, frameRate };
}

function toStart(start: number): GuideStep {
  if (start === 0) return TO_START;
  return { text: `Zieh den Abspielkopf auf ${spoken(start)}. Dort beginnt das Element.`, anchor: "timeline.ruler", done: { kind: "time", at: start } };
}

function flyAndSpin(world: GuideWorld): GuideStep[] {
  const { width } = frame(world);
  const { start, length } = visible(world);
  const from = -Math.round(width * 0.2);
  const to = Math.round(width * 0.78);
  const end = tenth(start + Math.min(FLIGHT_SECONDS, length * FLIGHT_SHARE));
  return [
    toStart(start),
    { text: `Schreib bei „Position“ ins linke Feld ${from} und drück Enter. Damit startet das Element links außerhalb.`, anchor: "property.position", done: { kind: "value", property: "position", value: [from] } },
    { text: "Klick auf die Raute neben der Position. Sie merkt sich den Wert für diesen Moment und heißt Keyframe.", anchor: "property.position.key", done: { kind: "keyframe", property: "position", at: start, value: [from] } },
    { text: "Klick auch bei „Drehung“ auf die Raute. Der Wert bleibt 0.", anchor: "property.rotation.key", done: { kind: "keyframe", property: "rotation", at: start, value: [0] } },
    { text: `Zieh den Abspielkopf in der Timeline auf ${spoken(end)}.`, anchor: "timeline.ruler", done: { kind: "time", at: end } },
    { text: `Schreib bei „Position“ ins linke Feld ${to} und drück Enter. Der zweite Keyframe entsteht von selbst.`, anchor: "property.position", done: { kind: "keyframe", property: "position", at: end, value: [to] } },
    { text: "Schreib bei „Drehung“ die Zahl 360 und drück Enter. Das ist eine ganze Umdrehung.", anchor: "property.rotation", done: { kind: "keyframe", property: "rotation", at: end, value: [360] } },
    ...REPLAY,
  ];
}

function growing(world: GuideWorld): GuideStep[] {
  const { start, length } = visible(world);
  const end = tenth(start + Math.min(1, length * FLIGHT_SHARE));
  return [
    toStart(start),
    { text: "Schreib bei „Skalierung“ in die ersten beiden Felder 20 und drück Enter. Das sind 20 % der Größe.", anchor: "property.scale", done: { kind: "value", property: "scale", value: [20, 20] } },
    { text: "Klick auf die Raute neben der Skalierung. Sie merkt sich die Größe für diesen Moment.", anchor: "property.scale.key", done: { kind: "keyframe", property: "scale", at: start, value: [20, 20] } },
    { text: `Zieh den Abspielkopf in der Timeline auf ${spoken(end)}.`, anchor: "timeline.ruler", done: { kind: "time", at: end } },
    { text: "Schreib bei „Skalierung“ in die ersten beiden Felder 100 und drück Enter.", anchor: "property.scale", done: { kind: "keyframe", property: "scale", at: end, value: [100, 100] } },
    ...REPLAY,
  ];
}

function shownOpacity(world: GuideWorld) {
  const opacity = findProperty(world.tree, propertyPath("opacity"));
  const [value] = numbers(opacity?.keys.at(-1)?.value ?? opacity?.value);
  return value || FULL_OPACITY;
}

function fadingOut(world: GuideWorld): GuideStep[] {
  const { start: begin, end, duration, frameRate } = visible(world);
  const start = Math.max(begin, tenth(end - FADE_OUT_SECONDS));
  const lastFrame = end - 1 / frameRate;
  const toEnd: GuideStep = end === duration
    ? { text: "Klick auf „Letzter Frame“. Damit springst du ans Ende des Videos.", anchor: "preview.end", done: { kind: "time", at: lastFrame } }
    : { text: `Zieh den Abspielkopf auf ${spoken(tenth(lastFrame))}. Kurz danach endet das Element.`, anchor: "timeline.ruler", done: { kind: "time", at: tenth(lastFrame) } };
  const last = "at" in toEnd.done ? toEnd.done.at : lastFrame;
  return [
    { text: `Zieh den Abspielkopf auf ${spoken(start)}, kurz vor das Ende.`, anchor: "timeline.ruler", done: { kind: "time", at: start } },
    { text: "Klick bei „Deckkraft“ auf die Raute. Bis hier bleibt das Element sichtbar.", anchor: "property.opacity.key", done: { kind: "keyframe", property: "opacity", at: start, value: [shownOpacity(world)] } },
    toEnd,
    { text: "Schreib bei „Deckkraft“ die Zahl 0 und drück Enter. 0 heißt unsichtbar.", anchor: "property.opacity", done: { kind: "keyframe", property: "opacity", at: last, value: [0] } },
    ...REPLAY,
  ];
}

function needsKeyframes(world: GuideWorld) {
  const run = { layer: world.selected[0] ?? null };
  return isAlreadyAnimated(FADE_IN, world, run) && !goalMet(FADE_IN, world, { ...run, known: [], origin: null });
}

function fadingIn(world: GuideWorld): GuideStep[] {
  const { start, length } = visible(world);
  if (!needsKeyframes(world)) return [
    toStart(start),
    { text: "Klick auf die Karte „Sanft“. Das Element erscheint nach und nach.", anchor: "motion.card", done: FADE_IN },
    ...(start === 0 ? [PLAY] : REPLAY),
  ];
  const end = tenth(start + Math.min(1, length * FLIGHT_SHARE));
  const shown = shownOpacity(world);
  return [
    toStart(start),
    { text: "Schreib bei „Deckkraft“ die Zahl 0 und drück Enter. 0 heißt unsichtbar.", anchor: "property.opacity", done: { kind: "keyframe", property: "opacity", at: start, value: [0] } },
    { text: `Zieh den Abspielkopf in der Timeline auf ${spoken(end)}.`, anchor: "timeline.ruler", done: { kind: "time", at: end } },
    { text: `Schreib bei „Deckkraft“ die Zahl ${formatNumber(shown)} und drück Enter.`, anchor: "property.opacity", done: { kind: "keyframe", property: "opacity", at: end, value: [shown] } },
    ...REPLAY,
  ];
}

export const FIRST_STEPS = "first-steps";

export function firstSteps(world: GuideWorld): Guide {
  const title = world.comp?.layers.find((layer) => layer.type === "Text");
  return { title: EDITOR_COMMAND_LABELS[FIRST_STEPS_COMMAND], layer: title?.id, steps: [
    { text: "Unten liegt die Timeline mit allen Elementen. Klick auf den Titel.", anchor: "timeline.layer", done: { kind: "select" } },
    WRITE_TEXT,
    { text: "Jetzt kommt Bewegung dazu: Klick auf die Karte „Aufsteigen“.", anchor: "motion.card", done: { kind: "preset", preset: "rise", direction: "in" } },
    PLAY,
    ...EXPORT,
  ] };
}

export const GUIDE_TOPICS: readonly GuideTopic[] = [
  { id: "add-text", title: "Text hinzufügen", build: (world) => onComp(world, "Text hinzufügen", [NEW_TEXT, WRITE_TEXT]) },
  { id: "fly-and-spin", title: "Hereinfliegen und drehen", build: (world) => onLayer(world, "Hereinfliegen und drehen", flyAndSpin(world)) },
  { id: "fade-in", title: "Weich einblenden", build: (world) => onLayer(world, "Weich einblenden", fadingIn(world)) },
  { id: "fade-out", title: "Am Ende ausblenden", build: (world) => onLayer(world, "Am Ende ausblenden", fadingOut(world)) },
  { id: "grow", title: "Größer werden lassen", build: (world) => onLayer(world, "Größer werden lassen", growing(world)) },
  { id: "later", title: "Später erscheinen lassen", build: (world) => {
    const start = tenth(frame(world).duration * LATER_SHARE);
    return onLayer(world, "Später erscheinen lassen", [
      { text: `Zieh den linken Rand des Balkens auf ${spoken(start)}. Vorher ist das Element unsichtbar.`, anchor: "timeline.layer.start", done: { kind: "timing", start } },
      TO_START, PLAY,
    ]);
  } },
  { id: "shadow", title: "Schatten hinzufügen", build: (world) => onLayer(world, "Schatten hinzufügen", [
    { text: "Such nach „Schlagschatten“. So heißt der Schatten hier.", anchor: "effects.search", done: { kind: "effect", effect: "Drop Shadow" } },
  ]) },
  { id: "media", title: "Bild oder Video einfügen", build: (world) => onComp(world, "Bild oder Video einfügen", [
    { text: "Klick auf „Importieren …“ und wähl ein Bild oder Video von deinem Computer.", anchor: "media.import", done: { kind: "addLayer", layer: "media" } },
  ]) },
  { id: "portrait", title: "Hochformat für Reels und TikTok", build: (world) => onComp(world, "Hochformat einstellen", [
    { text: "Wähl bei „Format“ den Eintrag „9:16 · Hochformat“ und klick auf „Übernehmen“.", anchor: "comp.format", done: { kind: "comp", width: 1080, height: 1920 } },
  ]) },
  { id: "export", title: "Als Video speichern", build: (world) => onComp(world, "Als Video speichern", EXPORT) },
];
