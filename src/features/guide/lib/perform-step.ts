import { invoke } from "@tauri-apps/api/core";
import type { GuideAnchor, GuideGoal } from "../types/guide";
import type { GuideRun, GuideWorld } from "../types/guide-run";
import { anchorInfo } from "./guide-anchors";
import { findAnchor, isDisabled } from "./guide-dom";
import { useGuideStore } from "./guide-store";

const READY_WAIT_MS = 3_000;
const READY_POLL_MS = 50;

export function canPerform(goal: GuideGoal) {
  return goal.kind !== "export" && !(goal.kind === "addLayer" && goal.layer === "media");
}

function isCurrent({ id, index }: GuideRun) {
  const { run } = useGuideStore.getState();
  return run?.status === "running" && run.id === id && run.index === index;
}

async function clickWhenReady(anchor: GuideAnchor, run: GuideRun) {
  const deadline = performance.now() + READY_WAIT_MS;
  while (isCurrent(run)) {
    const element = findAnchor(anchor, run.layer);
    if (element && !isDisabled(element)) {
      element.click();
      return;
    }
    if (performance.now() > deadline) throw new Error(`„${anchorInfo(anchor).label}“ ist gerade nicht erreichbar.`);
    await new Promise((resolve) => setTimeout(resolve, READY_POLL_MS));
  }
}

export async function performStep(run: GuideRun, world: GuideWorld) {
  const { anchor, done } = run.guide.steps[run.index];
  if (done.kind !== "play" && world.playing) findAnchor("preview.play", null)?.click();
  if (done.kind === "play" || done.kind === "open") return clickWhenReady(anchor, run);
  await invoke("guide_perform", { goal: done, comp: run.comp?.id ?? null, layer: run.layer });
}
