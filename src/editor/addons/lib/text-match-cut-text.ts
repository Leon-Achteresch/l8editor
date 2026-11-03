export const MAX_MATCH_CUT_CHARACTERS = 48;
const characters = new Intl.Segmenter(undefined, { granularity: "grapheme" });

export function matchCutTextLength(text: string): number {
  let count = 0;
  for (const _ of characters.segment(text)) {
    count += 1;
    if (count > MAX_MATCH_CUT_CHARACTERS) break;
  }
  return count;
}

export function limitMatchCutText(text: string): string {
  let count = 0;
  let end = 0;
  for (const part of characters.segment(text)) {
    if (count === MAX_MATCH_CUT_CHARACTERS) break;
    count += 1;
    end = part.index + part.segment.length;
  }
  return text.slice(0, end);
}
