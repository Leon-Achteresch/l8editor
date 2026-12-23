import type { TimelineLayer } from "../../timeline/types/row";
import type { EdgeMedium } from "../types/transitions";

const WITHOUT_PICTURE = new Set(["Null", "Camera", "Light"]);

export function clipMedia(clip: TimelineLayer): EdgeMedium[] {
  if (WITHOUT_PICTURE.has(clip.type)) return [];
  const sound = clip.hasAudio && clip.stretch > 0;
  if (clip.audioOnly) return sound ? ["audio"] : [];
  return sound ? ["video", "audio"] : ["video"];
}
