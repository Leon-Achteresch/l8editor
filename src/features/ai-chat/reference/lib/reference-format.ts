import type { ReferenceVideo, ReferenceWish } from "../types/reference-video";
import { referenceText, sentSheet } from "./reference-message";

const PIXELS_PER_TOKEN = 750;
const CHARS_PER_TOKEN = 3;
const TOKEN_STEP = 100;

export function clock(seconds: number) {
  const tenths = Math.round(seconds * 10);
  const minutes = Math.floor(tenths / 600);
  const rest = (tenths % 600) / 10;
  return `${minutes}:${rest.toLocaleString("de-DE", { minimumIntegerDigits: 2, minimumFractionDigits: 1, maximumFractionDigits: 1 })}`;
}

export function estimatedTokens(video: ReferenceVideo, wish: ReferenceWish) {
  const sheet = sentSheet(video, wish);
  const image = sheet ? sheet.width * sheet.height / PIXELS_PER_TOKEN : 0;
  const total = image + referenceText(video, wish).length / CHARS_PER_TOKEN;
  return Math.max(TOKEN_STEP, Math.round(total / TOKEN_STEP) * TOKEN_STEP);
}

export function referenceSummary(video: ReferenceVideo, wish: ReferenceWish) {
  const count = sentSheet(video, wish)?.times.length ?? 0;
  const images = count === 0 ? "ohne Bilder" : count === 1 ? "1 Bild" : `${count} Bilder`;
  return video.still ? `Standbild · ${images}` : `${clock(video.start)}–${clock(video.end)} · ${images}`;
}
