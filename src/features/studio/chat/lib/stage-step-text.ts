import type { ToolUseBlock } from "@/features/ai-chat/types/ai-chat";
import { CODE_SCENE_TOOL, DELEGATE_TOOL, FONT_TOOL, SKILL_TOOL, SPACE_TOOL } from "../../lib/studio-tools";

const RENDER = { done: "Szene gerechnet", running: "Szene wird gerechnet" };
const SPACE = { done: "Raum geprüft", running: "Raum wird geprüft" };
const AGENTS = { done: "Subagenten fertig", running: "Subagenten arbeiten" };
const SKILL = { done: "Skill gelesen", running: "Skill wird gelesen" };
const SKILL_SEARCH = { done: "Skills gesucht", running: "Skills werden gesucht" };
const FONT = { done: "Schrift geladen", running: "Schrift wird geladen" };
const FONT_SEARCH = { done: "Schriften gesucht", running: "Schriften werden gesucht" };
const SCENE_ACTIONS: ReadonlyMap<unknown, typeof RENDER> = new Map([
  ["guide", { done: "Anleitung für Szenen gelesen", running: "Anleitung für Szenen wird gelesen" }],
  ["preview", { done: "Szene angesehen", running: "Szene wird angesehen" }],
  ["read", { done: "Szene gelesen", running: "Szene wird gelesen" }],
  ["render", RENDER],
]);

export function stageStepText({ name, input }: ToolUseBlock, running: boolean): { name: string; detail: string | null } | null {
  const tense = running ? "running" : "done";
  if (name === SPACE_TOOL) return { name: SPACE[tense], detail: null };
  const { action, scene, name: skill, search, add }: Record<string, unknown> = typeof input === "object" && input !== null ? { ...input } : {};
  const detail = [skill, search, add].find((value) => typeof value === "string");
  if (name === DELEGATE_TOOL) return { name: AGENTS[tense], detail: null };
  if (name === SKILL_TOOL) return { name: (typeof search === "string" ? SKILL_SEARCH : SKILL)[tense], detail: typeof detail === "string" ? detail : null };
  if (name === FONT_TOOL) return { name: (typeof add === "string" ? FONT : FONT_SEARCH)[tense], detail: typeof detail === "string" ? detail : null };
  if (name !== CODE_SCENE_TOOL) return null;
  return { name: (SCENE_ACTIONS.get(action) ?? RENDER)[tense], detail: typeof scene === "string" ? scene : null };
}
