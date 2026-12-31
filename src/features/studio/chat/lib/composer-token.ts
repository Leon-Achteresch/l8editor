import type { ComposerToken, ComposerTrigger } from "../types/composer-menu";

const TOKEN = /(?:^|\s)([@#/])([^\s@#/]*)$/;
const ACTION = /^\/(\S*)$/;

export function composerToken(text: string, caret: number): ComposerToken | null {
  const before = text.slice(0, caret);
  const action = ACTION.exec(before);
  if (action) return { trigger: "/", query: action[1], start: 0, end: caret };
  const match = TOKEN.exec(before);
  if (!match) return null;
  return { trigger: match[1] as ComposerTrigger, query: match[2], start: caret - match[2].length - 1, end: caret };
}

export function withoutToken(text: string, { start, end }: ComposerToken) {
  const before = text.slice(0, start);
  const after = text.slice(end);
  return { text: before.endsWith(" ") && after.startsWith(" ") ? before + after.slice(1) : before + after, caret: before.length };
}
