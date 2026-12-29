import { z } from "zod";
import posters from "../previews/posters.json";
import type { MotionPreset } from "../types/motion-preset";

const STRIPS = import.meta.glob<string>("../previews/*.webp", { eager: true, query: "?url&no-inline", import: "default" });
const POSTER_FRAMES = z.record(z.string(), z.number().int().min(0).max(23)).parse(posters);

export function presetPreview({ id }: MotionPreset) {
  return { strip: STRIPS[`../previews/${id}.webp`], poster: POSTER_FRAMES[id] ?? 0 };
}
