import { MATCH_CUT_FORMATS, MATCH_CUT_FRAME_RATE, MATCH_CUT_STYLES, textMatchCutSchema } from "./text-match-cut-settings";
import type { MatchCutPlan, MeasureText } from "../types/text-match-cut";

const CONTEXTS = [
  { before: "und plötzlich wird die", after: "zum Anfang einer neuen Geschichte." },
  { before: "Es braucht nur eine andere", after: "und alles kommt in Bewegung." },
  { before: "Was bleibt, ist diese", after: "mitten im Wandel unserer Zeit." },
  { before: "Zwischen den Zeilen liegt", after: "als Einladung, weiterzudenken." },
  { before: "Wir entdecken jeden Tag", after: "in den kleinen Dingen des Lebens." },
  { before: "Die Zukunft beginnt mit", after: "und dem Mut, genauer hinzusehen." },
];
const BODY_LINES = [
  "Geschichten entstehen dort, wo wir genauer hinsehen und neue Fragen stellen.",
  "Es sind die kleinen Momente, die unsere Sicht auf die Welt verändern.",
  "Aus Gedanken werden Ideen. Aus Ideen wird etwas, das uns weiterbringt.",
  "Ein neuer Blick auf das Bekannte öffnet Räume für das Unerwartete.",
  "Wir sammeln Eindrücke, verbinden die Punkte und schreiben weiter.",
  "Nicht jede Antwort steht schon fest. Manchmal beginnt alles mit Neugier.",
  "Was gestern noch am Rand lag, rückt heute in die Mitte der Geschichte.",
  "Und mit jeder Seite wächst die Lust, den nächsten Schritt zu gehen.",
];
const FOCUS_LINE = 4;
const EXCERPT_LINES = 9;
const SAFE_TEXT_WIDTH = 0.72;
const TEXT_BASE_SIZE = 0.105;
const TEXT_SIZE_VARIATION = 0.005;
const TEXT_SIZE_VARIANTS = 4;
const LINE_HEIGHT = 1.48;
const FOCUS_BASELINE_OFFSET = 0.32;
const HIGHLIGHT_PADDING = 0.3;
const HIGHLIGHT_HEIGHT = 1.18;
const EXCERPT_OVERSCAN = 0.5;
const CONTEXT_LEAD_IN = "In den Geschichten unserer Zeit";

function fitExcerptLine(text: string, maxWidth: number, measure: (text: string) => number): string {
  const characters = Array.from(text);
  let start = 0;
  let end = characters.length;
  while (start < end) {
    const middle = Math.ceil((start + end) / 2);
    if (measure(characters.slice(0, middle).join("")) <= maxWidth) start = middle;
    else end = middle - 1;
  }
  return characters.slice(0, start).join("");
}

export function createMatchCutPlan(input: unknown, measure: MeasureText): MatchCutPlan {
  const settings = textMatchCutSchema.parse(input);
  const format = MATCH_CUT_FORMATS.find((item) => item.value === settings.format);
  const style = MATCH_CUT_STYLES.find((item) => item.value === settings.style);
  if (!format || !style) throw new Error("Unbekanntes Match-Cut-Format.");
  const { width, height } = format;
  const totalFrames = settings.duration * MATCH_CUT_FRAME_RATE;
  const count = settings.duration * settings.cutsPerSecond;
  const scenes = Array.from({ length: count }, (_, index) => {
    const context = CONTEXTS[index % CONTEXTS.length];
    const baseSize = Math.min(width, height) * (TEXT_BASE_SIZE + (index % TEXT_SIZE_VARIANTS) * TEXT_SIZE_VARIATION);
    const wordWidth = measure(settings.text, style.font, baseSize);
    if (!Number.isFinite(wordWidth) || wordWidth <= 0) throw new Error("Der Text konnte nicht vermessen werden.");
    const size = baseSize * Math.min(1, width * SAFE_TEXT_WIDTH / wordWidth);
    const focusWidth = measure(settings.text, style.font, size);
    const measureLine = (text: string) => measure(text, style.font, size);
    const before = `${CONTEXT_LEAD_IN} ${context.before}`.split(" ");
    const prefixSpace = (width - focusWidth) / 2;
    while (before.length > 1 && measureLine(`${before.slice(1).join(" ")} `) >= prefixSpace) before.shift();
    const prefix = `${before.join(" ")} `;
    const leading = size * LINE_HEIGHT;
    const x = width / 2 - measure(prefix, style.font, size) - focusWidth / 2;
    const y = height / 2 + size * FOCUS_BASELINE_OFFSET - FOCUS_LINE * leading;
    const lines = Array.from({ length: EXCERPT_LINES }, (_, line) => fitExcerptLine(line === FOCUS_LINE
      ? `${prefix}${settings.text} ${context.after}`
      : BODY_LINES[(line + index) % BODY_LINES.length], width - x + size * EXCERPT_OVERSCAN, measureLine));
    return {
      index, start: Math.round(index * totalFrames / count) / MATCH_CUT_FRAME_RATE,
      end: Math.round((index + 1) * totalFrames / count) / MATCH_CUT_FRAME_RATE,
      font: style.font, size, leading, x, y, lines,
      highlightWidth: focusWidth + size * HIGHLIGHT_PADDING, highlightHeight: size * HIGHLIGHT_HEIGHT,
    };
  });
  return { settings, width, height, frameRate: MATCH_CUT_FRAME_RATE, paper: style.paper, ink: style.ink, scenes };
}
