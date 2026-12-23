import { invoke } from "@tauri-apps/api/core";
import type { GuideGoal } from "../types/guide";
import type { GuideRun, GuideWorld } from "../types/guide-run";
import { findAnchor } from "./guide-dom";

export function canPerform(goal: GuideGoal) {
  return goal.kind !== "export" && !(goal.kind === "addLayer" && goal.layer === "media");
}

export async function performStep(run: GuideRun, world: GuideWorld) {
  const { anchor, done } = run.guide.steps[run.index];
  if (done.kind === "play" || done.kind === "open") {
    findAnchor(anchor, run.layer)?.click();
    return;
  }
  if (world.playing) findAnchor("preview.play", null)?.click();
  await invoke("guide_perform", { goal: done, comp: run.comp?.id ?? null, layer: run.layer });
}
