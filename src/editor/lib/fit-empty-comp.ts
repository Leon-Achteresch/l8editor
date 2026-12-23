import { DEFAULT_EDITOR_SETTINGS } from "@/lib/editor-settings";
import { toast } from "@/lib/toast";
import { useEditorSettings } from "@/stores/editor-settings-store";
import { START_COMPOSITION_NAME } from "./start-project";
import type { Snapshot } from "../types/editor";

const FORMAT_KEYS = ["width", "height", "frameRate"] as const;
const SAME_VALUE = 0.02;
const ROUNDED_TO_FRAMES = 0.51;
const number = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 2 });

const same = (a: number, b: number, tolerance = SAME_VALUE) => Math.abs(a - b) < tolerance;

export function fitEmptyCompMode(comp: Snapshot["comp"] | undefined) {
  const chosen = useEditorSettings.getState().project;
  const asCreated = comp?.name === START_COMPOSITION_NAME && !comp.layers.length && !comp.timelineTracks?.length
    && FORMAT_KEYS.every((key) => same(comp[key], chosen[key]))
    && same(comp.duration, chosen.duration, ROUNDED_TO_FRAMES / chosen.frameRate);
  if (!asCreated) return undefined;
  return FORMAT_KEYS.every((key) => chosen[key] === DEFAULT_EDITOR_SETTINGS.project[key]) ? "all" : "timing";
}

export function announceFittedComp(before: Snapshot["comp"] | undefined, after: Snapshot["comp"]) {
  if (!before || !after || before.id !== after.id || before.layers.length > 0) return;
  const format = FORMAT_KEYS.some((key) => before[key] !== after[key]) && `${after.width} × ${after.height}, ${number.format(after.frameRate)} fps`;
  const length = before.duration !== after.duration && `${number.format(after.duration)} s lang`;
  const changes = [format, length].filter(Boolean);
  if (changes.length) toast.info(`An dein Video angepasst: ${changes.join(", ")}.`);
}
