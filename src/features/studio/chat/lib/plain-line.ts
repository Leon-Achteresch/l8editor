const LINK = /\[([^\]]*)\]\([^)]*\)/g;
const EMPHASIS = /[*`]|__|~~/g;
const LINE_START = /^\s*(?:(?:#{1,6}|>|[-+•]|\d+[.)])\s+)+/;
const SAYS_SOMETHING = /[\p{L}\p{N}]/u;

export function plainLine(markdown: string): string {
  const lines = markdown.split("\n").map((line) => line.replace(LINK, "$1").replace(EMPHASIS, "").replace(LINE_START, "").trim());
  return lines.find((line) => SAYS_SOMETHING.test(line)) ?? "";
}
