const TEMPLATE_LABELS: ReadonlyMap<string, string> = new Map([
  ["Best Settings", "Beste Qualität"],
  ["Draft Settings", "Entwurf"],
  ["DV Settings", "DV"],
  ["Multi-Machine Settings", "Mehrere Rechner"],
  ["Current Settings", "Aktuelle Einstellungen"],
  ["High Quality", "Hohe Qualität"],
  ["High Quality with Alpha", "Hohe Qualität mit Alpha"],
  ["Lossless", "Verlustfrei"],
  ["Lossless with Alpha", "Verlustfrei mit Alpha"],
  ["Alpha Only", "Nur Alpha"],
  ["AIFF 48kHz", "AIFF · 48 kHz"],
  ["WAV 48kHz", "WAV · 48 kHz"],
  ["PNG Sequence", "PNG-Sequenz"],
  ["PNG Sequence with Alpha", "PNG-Sequenz mit Alpha"],
  ["TIFF Sequence", "TIFF-Sequenz"],
  ["TIFF Sequence with Alpha", "TIFF-Sequenz mit Alpha"],
  ["JPEG Sequence", "JPEG-Sequenz"],
  ["OpenEXR Sequence", "EXR-Sequenz"],
  ["OpenEXR Sequence with Alpha", "EXR-Sequenz mit Alpha"],
  ["Targa Sequence", "Targa-Sequenz"],
  ["Animated GIF", "Animiertes GIF"],
  ["WebM with Alpha", "WebM mit Alpha"],
  ["QuickTime (Uncompressed)", "QuickTime (unkomprimiert)"],
]);
const PART_LABELS: ReadonlyMap<string, string> = new Map([
  ...TEMPLATE_LABELS,
  ["Full", "Voll"],
  ["Half", "Halb"],
  ["Third", "Drittel"],
  ["Quarter", "Viertel"],
  ["Custom", "Benutzerdefiniert"],
  ["Level Auto", "Level automatisch"],
  ["Key every auto", "Keyframes automatisch"],
]);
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
