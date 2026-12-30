import { GLOSSARY, GLOSSARY_IDS, glossaryIdFor } from "../lib/glossary";

const STEMS = [
  "abspielkopf", "abtastrate", "alembic", "alpha", "amplitude", "animator", "ankerpunkt", "antialias", "arbeitsbereich", "auflösung", "bézier", "bewegungsunschärfe",
  "bildrate", "bildsequenz", "bitrate", "bokeh", "chroma", "codec", "color control", "compzeit", "deckkraft", "displacement", "dither", "easing", "easy ease",
  "einrasten", "einstellungsebene", "equalizer", "expression", "fade", "farbfläche", "farbkontext", "farbprofil", "farbraum", "farbrolle", "farbstopp", "feather",
  "framerate", "füllmethode", "gamma", "guide", "hilfslinie", "histogramm", "interpol", "jitter", "keyframe", "keying", "kompander", "komposition", "kompressor",
  "lieferprofil", "limiter", "loop", "lottie", "maske", "match-cut", "matte", "mischmodus", "null-objekt", "oszill", "parallax", "partikel", "peak", "precomp",
  "preset", "property", "prores", "proxy", "quantis", "raster", "render", "rotosk", "schnittliste", "schüchtern", "schutzbereich", "schwellwert", "shader", "sidechain",
  "spline", "stabilis", "stereo", "szenenerkennung", "tangente", "tiefenschärfe", "timecode", "time remap", "toleranz", "tracker", "tracking", "transform",
  "transkri", "turbulen", "variante", "vektor", "viewport", "vignett", "warp", "wellenform", "wiggle", "zeitmarke",
];
const TECHNICAL = new RegExp(`[\\p{L}\\p{N}-]*(${STEMS.join("|")})[\\p{L}\\p{N}-]*`, "giu");
const ABBREVIATION = /(?<![\p{L}\p{N}.-])[A-Z][A-Z0-9]{1,6}(?![\p{L}\p{N}]|:\d)/gu;
const EVERYDAY = new Set(["KI", "GPT", "OK", "PC", "ID", "ZIP", "PDF", "PNG", "JPG", "JPEG", "GIF", "KB", "MB", "GB", "TB", "URL", "USA", "USB", "RAM", "MIT", "ESC", "F1", "F2", "F6", "L8"]);

const LABELS = GLOSSARY_IDS.flatMap((id) => [GLOSSARY[id].term, GLOSSARY[id].english, ...GLOSSARY[id].keywords]).map((label) => label.toLowerCase());
const LABEL_WORDS = new Set(LABELS.flatMap((label) => label.split(/[^\p{L}\p{N}.]+/u)));

export function technicalTerms(text: string): string[] {
  return text.match(TECHNICAL) ?? [];
}

export function uncoveredTerms(text: string): string[] {
  const words = [...text.matchAll(TECHNICAL)]
    .filter(([word, stem]) => glossaryIdFor(word) === undefined && !LABELS.some((label) => label.includes(stem.toLowerCase())))
    .map(([word]) => word);
  const abbreviations = (text.match(ABBREVIATION) ?? []).filter((word) => !EVERYDAY.has(word) && !LABEL_WORDS.has(word.toLowerCase()));
  return [...words, ...abbreviations];
}
