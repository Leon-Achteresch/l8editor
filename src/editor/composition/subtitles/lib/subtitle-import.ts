import { z } from "zod";
import { subtitleAnimationSchema } from "./subtitle-animation";
import type { SubtitleAnimation } from "../types/subtitle-import";
import { engineCall } from "../../../lib/engine";

export const SRT_MAX_BYTES = 256_000;
const utf8Encoder = new TextEncoder();
const FRAME_TIME_TOLERANCE_SECONDS = 0.000001;
const seconds = z.number().finite().nonnegative();
export const srtPreviewSchema = z.object({
  comp: z.number().int().positive(), revision: z.number().int().nonnegative(),
  animation: z.enum(["fadeUpCharacters", "typewriter"]).optional(),
  selectedLayers: z.array(z.number().int().positive()),
  format: z.literal("srt"), timeBase: z.literal("compSeconds"),
  frameRate: z.number().finite().positive(), duration: z.number().finite().positive(),
  box: z.tuple([seconds, seconds, z.number().finite().positive(), z.number().finite().positive()]),
  fontSize: z.number().finite().min(1).max(72),
  cues: z.array(z.object({ number: z.number().int().positive(), sourceStart: seconds, sourceEnd: seconds,
    start: seconds, end: seconds, animationEnd: seconds.optional(), text: z.string().min(1).max(4000) }).strict()).min(1).max(200),
}).strict().superRefine((plan, context) => {
  let number = 0, end = 0, sourceEnd = 0;
  for (const cue of plan.cues) {
    if (cue.number <= number || cue.start < end || cue.end <= cue.start || cue.end > plan.duration
      || cue.sourceStart < sourceEnd || cue.sourceEnd <= cue.sourceStart || cue.sourceEnd > plan.duration || !cue.text.trim()
      || utf8Encoder.encode(cue.text).length > 4000) {
      context.addIssue({ code: "custom", message: "Unvollständige oder widersprüchliche SRT-Vorschau." });
    }
    if (plan.animation) {
      const frames = Math.round((cue.end - cue.start) * plan.frameRate);
      const expectedEnd = cue.start + Math.floor(frames / 2) / plan.frameRate;
      if (frames < 2 || cue.animationEnd === undefined || cue.animationEnd <= cue.start || cue.animationEnd >= cue.end
        || Math.abs(cue.animationEnd - expectedEnd) > FRAME_TIME_TOLERANCE_SECONDS)
        context.addIssue({ code: "custom", message: "Ungültige Cue-Animationszeit." });
    } else if (cue.animationEnd !== undefined) context.addIssue({ code: "custom", message: "Animationszeit ohne Vorlage." });
    number = cue.number; end = cue.end; sourceEnd = cue.sourceEnd;
  }
});

export async function inspectSrt(comp: number, text: string, animation: SubtitleAnimation = "none") {
  if (!text.trim() || utf8Encoder.encode(text).length > SRT_MAX_BYTES) throw new Error("SRT-Text fehlt oder überschreitet 256 kB.");
  subtitleAnimationSchema.parse(animation);
  const plan = srtPreviewSchema.parse(await engineCall("text.srtPreview", { comp, text, ...(animation === "none" ? {} : { animation }) }));
  if ((plan.animation ?? "none") !== animation) throw new Error("Die Vorschau gehört zu einer anderen Animation.");
  if (plan.comp !== comp) throw new Error("Die Vorschau gehört zu einer anderen Komposition.");
  return plan;
}

export async function readSrtFile(file: File): Promise<string> {
  if (!file.name.toLowerCase().endsWith(".srt") || file.size === 0 || file.size > SRT_MAX_BYTES) throw new Error("Eine nicht leere SRT-Datei bis 256 kB wählen.");
  let bytes: Uint8Array;
  try {
    bytes = new Uint8Array(await file.arrayBuffer());
  } catch {
    throw new Error("SRT-Datei konnte nicht geöffnet werden. Datei erneut wählen.");
  }

  const encoding = subtitleEncoding(bytes);
  let text: string;
  try {
    text = new TextDecoder(encoding, { fatal: true }).decode(bytes);
  } catch {
    throw new Error("Ungültige Textkodierung. Datei als UTF-8 oder UTF-16 mit BOM speichern.");
  }
  if (encoding !== "utf-8" && utf8Encoder.encode(text).length > SRT_MAX_BYTES) {
    throw new Error("Der Untertiteltext überschreitet nach der Konvertierung 256 kB.");
  }
  return text;
}

function subtitleEncoding(bytes: Uint8Array) {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return "utf-16le";
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return "utf-16be";
  return "utf-8";
}

const german = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 3 });

export function subtitleTime(seconds: number) { return `${german.format(seconds)} s`; }

export function subtitleTarget(frameRate: number, duration: number) {
  return `${german.format(frameRate)} Bilder/s · ${subtitleTime(duration)} lang`;
}

export function missingSubtitleInput(text: string, animation: string | null) {
  if (!text.trim()) return "Wähl zuerst eine SRT-Datei oder füg den Text ein.";
  return animation ? null : "Wähl zuerst bei „Animation“ einen Eintrag, zum Beispiel „Ohne Animation“.";
}
