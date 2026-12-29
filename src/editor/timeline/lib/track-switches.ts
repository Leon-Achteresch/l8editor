import type { TimelineClip, TimelineTrack } from "../types/timeline-track";
import { FEATURE_SWITCHES, switchApplies, switchIsOn } from "./layer-switches";

export function trackSwitches(kind: TimelineTrack["kind"], clips: TimelineClip[]) {
  return FEATURE_SWITCHES.filter((spec) => spec.command !== "solo" && (spec.command !== "video" || kind === "video")).map((spec) => {
    const concerned = clips.filter((clip) => switchApplies(clip, spec.command));
    const states = concerned.map((clip) => switchIsOn(clip, spec));
    return { command: spec.command, icon: spec.icon, title: spec.title, on: states.length > 0 && (spec.command === "lock" ? states.every(Boolean) : states.some(Boolean)), layers: concerned.map((clip) => clip.id) };
  });
}
