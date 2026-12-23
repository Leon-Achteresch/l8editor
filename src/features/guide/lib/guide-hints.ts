import { keyCompTime } from "@/editor/inspector/lib/properties";
import type { GuideGoal, GuideLayerKind, GuideProperty } from "../types/guide";
import type { GuideRun, GuideWorld } from "../types/guide-run";
import { atKeyTime, guideLayer, guideProperty, numbers } from "./guide-values";

const PROPERTY_NAMES: Record<GuideProperty, string> = {
  text: "Der Text", position: "Die Position", scale: "Die Skalierung", rotation: "Die Drehung", opacity: "Die Deckkraft",
};
const LAYER_NAMES: Record<GuideLayerKind, string> = { text: "ein Text", solid: "eine Farbfläche", shape: "eine Form", media: "ein Bild oder Video" };

export function formatNumber(value: number) {
  return value.toLocaleString("de-DE", { maximumFractionDigits: 1, useGrouping: false });
}

function formatValue(property: GuideProperty, value: number[]) {
  if (property === "position" || property === "scale") return value.slice(0, 2).map((part, axis) => `${axis === 0 ? "X" : "Y"} ${formatNumber(part)}`).join(", ");
  return formatNumber(value[0] ?? 0);
}

function valueHint(property: GuideProperty, found: number[], wanted: number[]) {
  return `${PROPERTY_NAMES[property]} steht auf ${formatValue(property, found)}. Gebraucht wird ${formatValue(property, wanted)}.`;
}

function timeHint(time: number, wanted: number) {
  return `Der Abspielkopf steht bei ${formatNumber(time)} s. Gebraucht wird ${formatNumber(wanted)} s.`;
}

function keyframeHint(goal: Extract<GuideGoal, { kind: "keyframe" }>, world: GuideWorld, run: GuideRun) {
  const property = guideProperty(world, run, goal.property);
  const layer = guideLayer(world, run);
  if (!property || !layer) return null;
  const times = property.keys.map((key) => keyCompTime(key.time, layer));
  const nearest = times.findIndex((time) => atKeyTime(time, goal.at));
  if (nearest >= 0) return valueHint(goal.property, numbers(property.keys[nearest].value), goal.value);
  if (!atKeyTime(world.time, goal.at)) return timeHint(world.time, goal.at);
  return `Bei ${formatNumber(goal.at)} s fehlt noch der Keyframe. Klick auf die Raute neben dem Wert.`;
}

export function goalHint(goal: GuideGoal, world: GuideWorld, run: GuideRun): string | null {
  switch (goal.kind) {
    case "time": return timeHint(world.time, goal.at);
    case "keyframe": return keyframeHint(goal, world, run);
    case "value": {
      const property = guideProperty(world, run, goal.property);
      return property && valueHint(goal.property, numbers(property.value), goal.value);
    }
    case "select": {
      const other = world.comp?.layers.find((layer) => layer.id === world.selected[0]);
      return other ? `Gerade ist „${other.name}“ ausgewählt.` : null;
    }
    case "addLayer": {
      const added = world.comp?.layers.find((layer) => !run.known.includes(layer.id));
      return added ? `„${added.name}“ passt hier nicht. Gebraucht wird ${LAYER_NAMES[goal.layer]}.` : null;
    }
    case "timing": {
      const layer = guideLayer(world, run);
      return layer && `Die Ebene läuft von ${formatNumber(layer.in)} s bis ${formatNumber(layer.out)} s. Gebraucht wird ${goal.start === undefined ? "" : `Anfang ${formatNumber(goal.start)} s`}${goal.start !== undefined && goal.end !== undefined ? ", " : ""}${goal.end === undefined ? "" : `Ende ${formatNumber(goal.end)} s`}.`;
    }
    case "text": return "Der Text ist noch unverändert. Klick nach dem Schreiben auf den Haken.";
    default: return null;
  }
}

export function describeProgress(run: GuideRun, world: GuideWorld): string {
  const step = run.guide.steps[Math.min(run.index, run.guide.steps.length - 1)];
  const hint = goalHint(step.done, world, run);
  return `Laufende Führung „${run.guide.title}“: Schritt ${run.index + 1} von ${run.guide.steps.length}, „${step.text}“.${hint ? ` Stand: ${hint}` : ""} Fragt der Nutzer dazu etwas, hilf ihm genau an dieser Stelle.`;
}

export function describeOutcome(run: GuideRun): string {
  const count = (mark: string) => run.marks.filter((current) => current === mark).length;
  const done = `Selbst erledigt: ${count("done")}, von der App erledigt: ${count("helped")}, übersprungen: ${count("skipped")} von ${run.marks.length}.`;
  if (run.status === "finished") return `Der Nutzer hat die Führung abgeschlossen. ${done}`;
  return `Der Nutzer hat die Führung bei Schritt ${run.index + 1} beendet. ${done}`;
}
