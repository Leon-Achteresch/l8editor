import type { StudioContext } from "../types/studio-context";
import { contextSchema } from "./studio-schemas";

export const STUDIO_CONTEXT_MARK = "Studio-Kontext:";

export function hasContext({ media, notes, styles, layers, skills, fonts }: StudioContext) {
  return [media, notes, styles, layers, skills, fonts].some((list) => list.length > 0);
}

export function contextText(context: StudioContext) {
  return `${STUDIO_CONTEXT_MARK}\n${JSON.stringify(context)}`;
}

export function isContextText(text: string) {
  return text.startsWith(STUDIO_CONTEXT_MARK);
}

export function readContext(text: string): StudioContext | null {
  try {
    const context = contextSchema.safeParse(JSON.parse(text.slice(STUDIO_CONTEXT_MARK.length)));
    return context.success ? context.data : null;
  } catch { return null; }
}
