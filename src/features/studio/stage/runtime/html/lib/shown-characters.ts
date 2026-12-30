const NUMERIC_ENTITY = /&#(?:x([0-9a-f]+)|(\d+));/gi;
const CSS_ESCAPE = /\\([0-9a-f]{1,6})\s?/gi;
const LAST_CODE_POINT = 0x10ffff;

const character = (digits: string, base: number) => {
  const code = Number.parseInt(digits, base);
  return code <= LAST_CODE_POINT ? String.fromCodePoint(code) : "";
};

export function shownCharacters(markup: string): Set<string> {
  const text = markup
    .replace(NUMERIC_ENTITY, (_, hex: string | undefined, decimal: string) => (hex ? character(hex, 16) : character(decimal, 10)))
    .replace(CSS_ESCAPE, (_, hex: string) => character(hex, 16));
  return new Set(text + text.toUpperCase() + text.toLowerCase());
}
