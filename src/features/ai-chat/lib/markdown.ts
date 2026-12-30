import type { InlineToken, MarkdownBlock } from "../types/markdown";

const FENCE = /^\s*(`{3,}(?!.*`)|~{3,})/;
const MAX_INLINE_CHARS = 5_000;
const HEADING = /^\s{0,3}#{1,6}\s+(.*?)\s*#*$/;
const BULLET = /^\s*[-*+]\s+(.*)$/;
const NUMBERED = /^\s*(\d{1,9})[.)]\s+(.*)$/;
const QUOTE = /^\s*>\s?(.*)$/;
const TABLE_RULE = /^:?-+:?$/;
const ESCAPED_PIPE = "\0";
const LINE_BREAK = /<br ?\/?>/gi;
const INLINE = /(`+)(.+?)\1|\*\*([^\s*](?:.*?\S)?)\*\*|(^|[^\w*])\*([^\s*](?:[^*\n]*[^\s*])?)\*(?!\w)|(^|[^\w_])_([^\s_](?:[^_\n]*[^\s_])?)_(?!\w)|\[([^\]\n]+)\]\((\S+?)\)/;

function inlineToken(match: RegExpExecArray): InlineToken {
  const [, , code, strong, , star, , underscore, label, url] = match;
  if (code !== undefined) return { type: "code", text: code.trim() || code };
  if (strong !== undefined) return { type: "strong", children: parseInline(strong) };
  const em = star ?? underscore;
  if (em !== undefined) return { type: "em", children: parseInline(em) };
  return { type: "text", text: label === url ? url : `${label} (${url})` };
}

export function parseInline(text: string): InlineToken[] {
  if (text.length > MAX_INLINE_CHARS) return [{ type: "text", text }];
  const tokens: InlineToken[] = [];
  let rest = text;
  for (let match = INLINE.exec(rest); match; match = INLINE.exec(rest)) {
    const before = rest.slice(0, match.index) + (match[4] ?? match[6] ?? "");
    if (before) tokens.push({ type: "text", text: before });
    tokens.push(inlineToken(match));
    rest = rest.slice(match.index + match[0].length);
  }
  return rest ? [...tokens, { type: "text", text: rest }] : tokens;
}

function cellsOf(line: string) {
  const row = line.trim().replaceAll("\\|", ESCAPED_PIPE);
  const inner = row.slice(row.startsWith("|") ? 1 : 0, row.length > 1 && row.endsWith("|") ? -1 : undefined);
  return inner.split("|").map((cell) => cell.trim().replaceAll(ESCAPED_PIPE, "|").replace(LINE_BREAK, "\n"));
}

function startsTable(lines: string[], start: number) {
  if (!lines[start].includes("|") || !lines[start + 1]?.includes("|")) return false;
  const rule = cellsOf(lines[start + 1]);
  return rule.every((cell) => TABLE_RULE.test(cell)) && rule.length === cellsOf(lines[start]).length;
}

function startsBlock(lines: string[], index: number) {
  return !lines[index].trim() || [FENCE, HEADING, BULLET, NUMBERED, QUOTE].some((pattern) => pattern.test(lines[index])) || startsTable(lines, index);
}

function takeWhile(lines: string[], start: number, matches: (line: string, index: number) => boolean) {
  let end = start;
  while (end < lines.length && matches(lines[end], end)) end += 1;
  return lines.slice(start, end);
}

function readCode(lines: string[], start: number, fence: string): [MarkdownBlock, number] {
  const body = takeWhile(lines, start + 1, (line) => !line.trim().startsWith(fence));
  return [{ type: "code", text: body.join("\n") }, start + body.length + 2];
}

function readList(lines: string[], start: number, pattern: RegExp): [MarkdownBlock, number] {
  const items: string[] = [];
  let index = start;
  while (index < lines.length) {
    const item = pattern.exec(lines[index]);
    if (item) items.push(item.at(-1) ?? "");
    else if (items.length && !startsBlock(lines, index)) items[items.length - 1] += `\n${lines[index].trim()}`;
    else break;
    index += 1;
  }
  const first = pattern === NUMBERED ? Number(NUMBERED.exec(lines[start])?.[1] ?? 1) : 1;
  return [{ type: "list", ordered: pattern === NUMBERED, start: first, items: items.map(parseInline) }, index];
}

function readTable(lines: string[], start: number): [MarkdownBlock, number] {
  const head = cellsOf(lines[start]);
  const body = takeWhile(lines, start + 2, (line, index) => line.includes("|") && !startsBlock(lines, index)).map(cellsOf);
  const rows = body.map((cells) => head.map((_, column) => parseInline(cells[column] ?? "")));
  return [{ type: "table", head: head.map(parseInline), rows }, start + 2 + rows.length];
}

function readBlock(lines: string[], start: number): [MarkdownBlock, number] {
  const line = lines[start];
  const fence = FENCE.exec(line)?.[1];
  if (fence) return readCode(lines, start, fence);
  const heading = HEADING.exec(line);
  if (heading) return [{ type: "heading", children: parseInline(heading[1]) }, start + 1];
  if (startsTable(lines, start)) return readTable(lines, start);
  if (BULLET.test(line)) return readList(lines, start, BULLET);
  if (NUMBERED.test(line)) return readList(lines, start, NUMBERED);
  if (QUOTE.test(line)) {
    const quoted = takeWhile(lines, start, (candidate) => QUOTE.test(candidate));
    return [{ type: "quote", children: parseInline(quoted.map((entry) => QUOTE.exec(entry)?.[1] ?? "").join("\n")) }, start + quoted.length];
  }
  const paragraph = [line, ...takeWhile(lines, start + 1, (_, index) => !startsBlock(lines, index))];
  return [{ type: "paragraph", children: parseInline(paragraph.join("\n")) }, start + paragraph.length];
}

export function parseMarkdown(text: string): MarkdownBlock[] {
  const lines = text.replaceAll("\r\n", "\n").split("\n");
  const blocks: MarkdownBlock[] = [];
  let index = 0;
  while (index < lines.length) {
    if (!lines[index].trim()) { index += 1; continue; }
    const [block, next] = readBlock(lines, index);
    blocks.push(block);
    index = next;
  }
  return blocks;
}
