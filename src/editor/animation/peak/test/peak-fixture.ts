import { z } from "zod";
import { peakPlanSchema, peakSettingsSchema, peakTargetSchema } from "../lib/peak-pattern";
import type { PeakPlan } from "../types/peak-pattern";
import type { PropertyValue } from "../../../inspector/types/properties";

export const peakFixtureProperty: PropertyValue = {
  uid: 3, name: "Rotation", path: "transform/rotation", type: "scalar", value: 12, keys: [],
};
export const peakFixtureTarget = { comp: 1, layer: 2, prop: peakFixtureProperty.uid };
const request = z.object({ target: peakTargetSchema, settings: peakSettingsSchema }).strict();
export const peakApplyFixtureSchema = request.extend({ expectedPlan: peakPlanSchema, confirmPattern: z.literal(true) });

export function peakFixturePlan(params: unknown, installed: PeakPlan | null = null, revision = 14): PeakPlan {
  const { target, settings } = request.parse(params);
  if (JSON.stringify(target) !== JSON.stringify(peakFixtureTarget)) throw new Error("Testziel fehlt.");
  const { startSeconds: start, durationSeconds: duration, peakFraction, delta } = settings;
  const [amount] = delta;
  if (amount === undefined || delta.length !== 1) throw new Error("Ausschlag muss skalar sein.");
  const base = 12;
  const rows = [start, start + duration * peakFraction, start + duration].map((time, index) => {
    // Ties snap to the earlier frame in the native grid.
    const frame = Math.ceil(time * 25 - 0.5);
    return { compSeconds: frame / 25, layerSeconds: frame / 25, layerTick: String(frame * 10_160_640_000), value: [index === 1 ? base + amount : base] };
  });
  const [first, peak, end] = rows;
  if (!first || !peak || !end || !(first.compSeconds < peak.compSeconds && peak.compSeconds < end.compSeconds) || end.compSeconds >= 10) {
    throw new Error("Nach Frame-Rundung sind drei verschiedene Keyframe-Zeiten erforderlich.");
  }
  const same = JSON.stringify(installed?.rows) === JSON.stringify(rows);
  if (installed && amount !== 0 && !same && installed.rows.some((row) => row.compSeconds >= first.compSeconds && row.compSeconds <= end.compSeconds)) {
    throw new Error("Im Pulsbereich liegen bereits Keyframes. Wähle einen freien Bereich.");
  }

  return {
    revision, name: "Intro / Titel / Rotation", unit: "Grad", path: "transform/rotation",
    target, settings, base: [base], rows: [first, peak, end],
    sourceJson: JSON.stringify({ revision, property: peakFixtureProperty, installed: installed?.rows }),
    keysJson: JSON.stringify(rows),
    changed: amount !== 0 && !same,
  };
}
