import type { ExportFrameSize, ExportOptions, ExportPreset } from "../types/export";

const FHD = 1080;
const FALLBACK_SIZE: ExportFrameSize = { width: 1920, height: 1080, frameRate: 30 };
const HIGH_RATE = 40;

const YOUTUBE_KBIT = [
  { side: 720, normal: 6500, fast: 9500 },
  { side: 1080, normal: 12000, fast: 18000 },
  { side: 1440, normal: 20000, fast: 30000 },
  { side: Infinity, normal: 45000, fast: 68000 },
];

export const OWN_EXPORT_SETTINGS = "own";

export const EXPORT_PRESETS: ExportPreset[] = [
  { id: "youtube", label: "YouTube", format: "h264", ratios: ["16:9"] },
  { id: "tiktok", label: "TikTok", format: "h264", ratios: ["9:16"] },
  { id: "reels", label: "Instagram Reel oder Story", format: "h264", ratios: ["9:16"] },
  { id: "instagram", label: "Instagram Beitrag", format: "h264", ratios: ["4:5", "1:1"] },
  { id: "messenger", label: "WhatsApp und E-Mail · kleine Datei", format: "h264", ratios: [] },
  { id: "podcast", label: "Podcast · nur Ton", format: "wav", ratios: [] },
];

export function presetBitrate(preset: string, { width, height, frameRate }: ExportFrameSize) {
  const side = Math.min(width, height);
  const fast = frameRate > HIGH_RATE;
  if (preset === "messenger") return Math.round((fast ? 4500 : 3000) * Math.min(1, side / FHD));
  if (preset !== "youtube") return fast ? 15000 : 10000;
  const row = YOUTUBE_KBIT.find((entry) => side <= entry.side) ?? YOUTUBE_KBIT[1];
  return fast ? row.fast : row.normal;
}

export function presetOptions(preset: string, options: ExportOptions, size: ExportFrameSize | null): ExportOptions {
  return {
    ...options, resolution: "full", frameRate: "", quality: "best", audio: "auto", sampleRate: "48000", audioChannels: "stereo", transparency: false,
    bitrate: String(presetBitrate(preset, size ?? FALLBACK_SIZE)),
  };
}

const RATIOS: Record<string, number> = { "16:9": 16 / 9, "9:16": 9 / 16, "4:5": 4 / 5, "1:1": 1 };

export function presetFormatHint(preset: ExportPreset | undefined, { width, height }: ExportFrameSize) {
  if (!preset?.ratios.length || preset.ratios.some((ratio) => Math.abs(RATIOS[ratio] - width / height) < 0.02)) return null;
  return `${preset.label} zeigt ${preset.ratios.join(" oder ")}. Dein Video hat ein anderes Format und bekommt dort Ränder.`;
}
