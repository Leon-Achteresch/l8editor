import type { StageFont } from "../../../types/stage-messages";

const WEIGHT = /font-weight\s*:\s*(\d{1,4}|normal|bold|bolder|lighter)|font\s*:\s*[^;"']*?\b(\d{3}|bold)\b/gi;
const BOLD_TAG = /<(b|strong|h[1-6]|th)\b/i;
const NORMAL = 400;
const BOLD = 700;

const weightOf = (name: string) => (/^\d+$/.test(name) ? Number(name) : /bold/i.test(name) ? BOLD : NORMAL);

export function closestWeight(available: readonly number[], wanted: number): number {
  const sorted = [...available].sort((a, b) => a - b);
  if (sorted.includes(wanted)) return wanted;
  const lighter = sorted.filter((weight) => weight < wanted).reverse();
  const heavier = sorted.filter((weight) => weight > wanted);
  if (wanted >= NORMAL && wanted <= 500) {
    const near = heavier.filter((weight) => weight <= 500);
    return [...near, ...lighter, ...heavier][0];
  }
  return (wanted < NORMAL ? [...lighter, ...heavier] : [...heavier, ...lighter])[0];
}

export function usedFonts(markup: string, fonts: readonly StageFont[]): StageFont[] {
  const wanted = new Set([NORMAL, ...(BOLD_TAG.test(markup) ? [BOLD] : [])]);
  for (const [, plain, short] of markup.matchAll(WEIGHT)) wanted.add(weightOf(plain ?? short));
  const families = [...new Set(fonts.map(({ family }) => family))].filter((family, index) => index === 0 || markup.includes(family));
  return families.flatMap((family) => {
    const own = fonts.filter((font) => font.family === family);
    const chosen = new Set([...wanted].map((weight) => closestWeight(own.map((font) => font.weight), weight)));
    return own.filter((font) => chosen.has(font.weight));
  });
}
