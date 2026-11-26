import { outputFolderPrefix, outputPathInput } from "../../lib/output-path";
import type { ExportOptions } from "../types/export";

export const EXPORT_FORMATS = [
  {
    id: "h264",
    label: "MP4 · H.264",
    extension: "mp4",
    hint: "Universell abspielbar",
    alpha: false,
    audio: true,
    sequence: false,
  },
  {
    id: "hevc",
    label: "MP4 · HEVC",
    extension: "mp4",
    hint: "Kompaktes Video",
    alpha: false,
    audio: true,
    sequence: false,
  },
  {
    id: "av1",
    label: "MP4 · AV1",
    extension: "mp4",
    hint: "Moderner Videocodec",
    alpha: false,
    audio: true,
    sequence: false,
  },
  {
    id: "prores",
    label: "MOV · ProRes",
    extension: "mov",
    hint: "Für die Weiterbearbeitung",
    alpha: true,
    audio: true,
    sequence: false,
  },
  {
    id: "webm",
    label: "WebM · VP9",
    extension: "webm",
    hint: "Video fürs Web",
    alpha: true,
    audio: true,
    sequence: false,
  },
  {
    id: "gif",
    label: "GIF",
    extension: "gif",
    hint: "Animiert, ohne Ton",
    alpha: false,
    audio: false,
    sequence: false,
  },
  {
    id: "png",
    label: "PNG-Sequenz",
    extension: "png",
    hint: "Verlustfreie Einzelbilder",
    alpha: true,
    audio: false,
    sequence: true,
  },
  {
    id: "jpeg",
    label: "JPEG-Sequenz",
    extension: "jpg",
    hint: "Kompakte Einzelbilder",
    alpha: false,
    audio: false,
    sequence: true,
  },
  {
    id: "tiff",
    label: "TIFF-Sequenz",
    extension: "tif",
    hint: "Einzelbilder für die Produktion",
    alpha: true,
    audio: false,
    sequence: true,
  },
  {
    id: "exr",
    label: "EXR-Sequenz",
    extension: "exr",
    hint: "HDR und Compositing",
    alpha: true,
    audio: false,
    sequence: true,
  },
  {
    id: "tga",
    label: "Targa-Sequenz",
    extension: "tga",
    hint: "Unkomprimierte Einzelbilder",
    alpha: true,
    audio: false,
    sequence: true,
  },
  {
    id: "uncompressed",
    label: "MOV · Unkomprimiert",
    extension: "mov",
    hint: "Sehr große Dateien",
    alpha: true,
    audio: true,
    sequence: false,
  },
  {
    id: "wav",
    label: "WAV",
    extension: "wav",
    hint: "Nur Audio",
    alpha: false,
    audio: true,
    sequence: false,
  },
  {
    id: "aiff",
    label: "AIFF",
    extension: "aif",
    hint: "Nur Audio",
    alpha: false,
    audio: true,
    sequence: false,
  },
] as const;

export const DEFAULT_EXPORT_OPTIONS: ExportOptions = {
  timeSpan: "comp",
  start: "0",
  end: "",
  resolution: "full",
  frameRate: "",
  quality: "best",
  bitrate: "16000",
  audio: "auto",
  sampleRate: "48000",
  audioChannels: "stereo",
  transparency: false,
  motionBlur: true,
  proresProfile: "hq",
};

export function exportFileName(name: string) {
  return (
    name
      .replace(/[<>:"/\\|?*\[\]#\u0000-\u001f]/g, "_")
      .replace(/[.\s]+$/g, "")
      .trim() || "Komposition"
  );
}

export function exportPaths(folder: string, name: string, formats: string[]) {
  const prefix = outputFolderPrefix(outputPathInput(folder));
  const separator = prefix.slice(-1);
  return EXPORT_FORMATS.filter((format) => formats.includes(format.id)).map(
    (format) => ({
      ...format,
      path: `${prefix}${name.trim()}_${format.id}${format.sequence ? `${separator}${name.trim()}_[#####]` : ""}.${format.extension}`,
    }),
  );
}

export function exportValidation(
  name: string,
  formats: string[],
  options: ExportOptions,
  duration?: number,
) {
  if (
    !name.trim() ||
    exportFileName(name) !== name.trim() ||
    name === "." ||
    name === ".."
  )
    return "Bitte einen gültigen Dateinamen ohne Sonderzeichen eingeben.";
  if (!formats.length) return "Bitte mindestens ein Format auswählen.";
  if (
    options.frameRate &&
    (!Number.isFinite(Number(options.frameRate)) ||
      Number(options.frameRate) < 1 ||
      Number(options.frameRate) > 240)
  )
    return "Die Bildrate muss zwischen 1 und 240 liegen.";
  if (
    !Number.isFinite(Number(options.bitrate)) ||
    Number(options.bitrate) < 50 ||
    Number(options.bitrate) > 500000
  )
    return "Die Bitrate muss zwischen 50 und 500.000 kbit/s liegen.";
  if (options.timeSpan === "custom") {
    const start = Number(options.start),
      end = Number(options.end);
    if (
      !options.start.trim() ||
      !options.end.trim() ||
      !Number.isFinite(start) ||
      !Number.isFinite(end) ||
      start < 0 ||
      end <= start ||
      (duration !== undefined && end > duration)
    )
      return "Start und Ende müssen innerhalb der Komposition liegen; das Ende muss nach dem Start liegen.";
  }
  return null;
}

export function exportRequest(
  comp: number,
  folder: string,
  name: string,
  formats: string[],
  options: ExportOptions,
) {
  return {
    comp,
    settings: {
      timeSpan: options.timeSpan,
      resolution: options.resolution,
      quality: options.quality,
      proxyUse: "none",
      motionBlur: options.motionBlur,
      frameRate: options.frameRate ? Number(options.frameRate) : null,
      ...(options.timeSpan === "custom"
        ? { start: Number(options.start), end: Number(options.end) }
        : {}),
    },
    outputs: exportPaths(folder, name, formats).map((format) => ({
      format: format.id,
      output: format.path,
      bitrate: Number(options.bitrate),
      audio: format.audio ? options.audio : "off",
      sampleRate: Number(options.sampleRate),
      audioChannels: options.audioChannels,
      channels: options.transparency && format.alpha ? "rgba" : "rgb",
      ...(format.id === "prores"
        ? {
            proresProfile: options.transparency
              ? "4444"
              : options.proresProfile,
          }
        : {}),
    })),
  };
}
