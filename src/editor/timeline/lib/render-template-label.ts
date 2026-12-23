import labels from "./render-template-labels.json";

const TEMPLATE_LABELS: ReadonlyMap<string, string> = new Map(Object.entries(labels.templates));
const PART_LABELS: ReadonlyMap<string, string> = new Map([...TEMPLATE_LABELS, ...Object.entries(labels.parts)]);
const PART_SEPARATOR = " · ";
const ENGINE_SUMMARY = /^(?:(?:Best|Draft) Settings|H\.264|Apple ProRes [^·]+|HEVC \(H\.265\)|AV1|WebM \([^·]+\)|(?:PNG|JPEG|TIFF|OpenEXR|Targa) Sequence|Animated GIF|WAV|AIFF|QuickTime \([^·]+\)) · /;
const H264_TEMPLATE = /^H\.264 - Match Render Settings - (\d+) Mbps$/;
const KILOBITS = /(\d+) kbps/g;
const QUALITY = /^Quality (\d+)$/;
const KEY_INTERVAL = /^Key every (\d+)$/;

function partLabel(part: string) {
  return PART_LABELS.get(part) ?? part
    .replace(KILOBITS, (_match, rate: string) => `${Number(rate).toLocaleString("de-DE")} kbit/s`)
    .replace(QUALITY, "Qualität $1")
    .replace(KEY_INTERVAL, "Keyframe alle $1 Bilder");
}

export function renderTemplateLabel(name: string) {
  const label = TEMPLATE_LABELS.get(name) ?? name.replace(H264_TEMPLATE, "H.264 · $1 Mbit/s");
  if (label !== name || !ENGINE_SUMMARY.test(name)) return label;
  return name.split(PART_SEPARATOR).map(partLabel).join(PART_SEPARATOR);
}
