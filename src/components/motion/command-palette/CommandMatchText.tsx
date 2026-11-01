import { commandMatchRanges } from "../lib/command-match";
import type { CommandMatchTextProps } from "../types/command-palette-parts";

export function CommandMatchText({ text, query }: CommandMatchTextProps) {
  const ranges = commandMatchRanges(text, query);
  if (!ranges.length) return text;
  const parts = [];
  let offset = 0;
  for (const [start, end] of ranges) {
    if (start > offset) parts.push(text.slice(offset, start));
    parts.push(<mark key={start}>{text.slice(start, end)}</mark>);
    offset = end;
  }
  parts.push(text.slice(offset));
  return <>{parts}</>;
}
