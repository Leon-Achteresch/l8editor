import { invoke } from "@tauri-apps/api/core";
import type { GuideAnchor, GuideGoal } from "../types/guide";
import type { GuideRun, GuideWorld } from "../types/guide-run";
import { anchorInfo } from "./guide-anchors";
import { findAnchor, isDisabled } from "./guide-dom";

const READY_WAIT_MS = 3_000;
const READY_POLL_MS = 50;

export function canPerform(goal: GuideGoal) {
  return goal.kind !== "export" && !(goal.kind === "addLayer" && goal.layer === "media");
}

async function readyAnchor(anchor: GuideAnchor, layer: number | null) {
  const deadline = performance.now() + READY_WAIT_MS;
  while (performance.now() < deadline) {
    const element = findAnchor(anchor, layer);
    if (element && !isDisabled(element)) return element;
    await new Promise((resolve) => setTimeout(resolve, READY_POLL_MS));
  }
  throw new Error(`„${anchorInfo(anchor).label}“ ist gerade nicht erreichbar.`);
}

export async function performStep(run: GuideRun, world: GuideWorld) {
  const { anchor, done } = run.guide.steps[run.index];
  if (done.kind === "play") {
    findAnchor(anchor, run.layer)?.click();
    return;
  }
  if (world.playing) findAnchor("preview.play", null)?.click();
  if (done.kind === "open") {
    (await readyAnchor(anchor, run.layer)).click();
    return;
  }
  await invoke("guide_perform", { goal: done, comp: run.comp?.id ?? null, layer: run.layer });
}
