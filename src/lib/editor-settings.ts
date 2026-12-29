import { z } from "zod";

const within = (min: number, max: number, fallback: number) => z.number().min(min).max(max).catch(fallback);
const pixels = (fallback: number) => z.number().int().min(4).max(30_000).catch(fallback);
const flag = (fallback: boolean) => z.boolean().catch(fallback);

export const EXPORT_FORMAT_IDS = ["h264", "hevc", "av1", "prores", "webm", "gif", "png", "jpeg", "tiff", "exr", "tga", "uncompressed", "wav", "aiff"] as const;

const generalSchema = z.object({ startScreen: z.enum(["welcome", "overview", "last"]).catch("welcome"), collaboration: flag(false) });
const updatesSchema = z.object({ mode: z.enum(["install", "notify", "manual"]).catch("install") });

const projectSchema = z.object({
  width: pixels(1920),
  height: pixels(1080),
  frameRate: within(1, 240, 30),
  duration: within(1, 86_400, 5),
  background: z.string().regex(/^#[\da-f]{6}$/i).catch("#000000"),
});

const timelineSchema = z.object({
  snapping: flag(true),
  wheel: z.enum(["vertical", "horizontal"]).catch("vertical"),
  textSeconds: within(0, 3_600, 0),
});

const playbackSchema = z.object({
  audioOutput: z.object({ id: z.string().max(200), label: z.string().max(200) }).catch({ id: "", label: "" }),
});

const exportSchema = z.object({
  formats: z.array(z.enum(EXPORT_FORMAT_IDS)).min(1).catch(["h264"]),
  resolution: z.enum(["full", "half", "quarter"]).catch("full"),
  frameRate: z.union([z.literal(0), z.number().min(1).max(240)]).catch(0),
  quality: z.enum(["best", "draft"]).catch("best"),
  bitrate: within(50, 500_000, 16_000),
  audio: z.enum(["auto", "on", "off"]).catch("auto"),
  sampleRate: z.enum(["48000", "44100", "96000"]).catch("48000"),
  audioChannels: z.enum(["stereo", "mono"]).catch("stereo"),
  proresProfile: z.enum(["proxy", "lt", "standard", "hq"]).catch("hq"),
  transparency: flag(false),
  motionBlur: flag(true),
});

const DEFAULTS = {
  general: generalSchema.parse({}),
  updates: updatesSchema.parse({}),
  project: projectSchema.parse({}),
  timeline: timelineSchema.parse({}),
  playback: playbackSchema.parse({}),
  export: exportSchema.parse({}),
};

export const editorSettingsSchema = z.object({
  general: generalSchema.catch(DEFAULTS.general),
  updates: updatesSchema.catch(DEFAULTS.updates),
  project: projectSchema.catch(DEFAULTS.project),
  timeline: timelineSchema.catch(DEFAULTS.timeline),
  playback: playbackSchema.catch(DEFAULTS.playback),
  export: exportSchema.catch(DEFAULTS.export),
});

export const DEFAULT_EDITOR_SETTINGS = editorSettingsSchema.parse({});

export function readEditorSettings(value: unknown) {
  const parsed = editorSettingsSchema.safeParse(value);
  return parsed.success ? parsed.data : DEFAULT_EDITOR_SETTINGS;
}
