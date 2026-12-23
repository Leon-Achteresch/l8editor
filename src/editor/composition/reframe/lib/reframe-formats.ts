import type { ReframeFormat } from "../types/reframe";

export const REFRAME_FORMATS: ReframeFormat[] = [
  { id: "9:16", ratio: 9 / 16, use: "TikTok, Reels, Shorts" },
  { id: "4:5", ratio: 4 / 5, use: "Instagram hoch" },
  { id: "1:1", ratio: 1, use: "Instagram quadratisch" },
  { id: "16:9", ratio: 16 / 9, use: "YouTube, Fernseher" },
];

const SAME_RATIO = 0.01;

export function otherFormats(width: number, height: number) {
  return REFRAME_FORMATS.filter((format) => Math.abs(format.ratio - width / height) > SAME_RATIO);
}
