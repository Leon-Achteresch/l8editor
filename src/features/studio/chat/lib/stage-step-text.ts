import type { ToolUseBlock } from "@/features/ai-chat/types/ai-chat";
import { CODE_SCENE_TOOL, SPACE_TOOL } from "../../lib/studio-tools";

const RENDER = { done: "Szene gerechnet", running: "Szene wird gerechnet" };
const SPACE = { done: "Raum geprüft", running: "Raum wird geprüft" };
const SCENE_ACTIONS: ReadonlyMap<unknown, typeof RENDER> = new Map([
  ["guide", { done: "Anleitung für Szenen gelesen", running: "Anleitung für Szenen wird gelesen" }],
  ["preview", { done: "Szene angesehen", running: "Szene wird angesehen" }],
  ["read", { done: "Szene gelesen", running: "Szene wird gelesen" }],
  ["render", RENDER],
]);

export function stageStepText({ name, input }: ToolUseBlock, running: boolean): { name: string; detail: string | null } | null {
  const tense = running ? "running" : "done";
  if (name === SPACE_TOOL) return { name: SPACE[tense], detail: null };
  if (name !== CODE_SCENE_TOOL) return null;
  const { action, scene }: { action?: unknown; scene?: unknown } = typeof input === "object" && input !== null ? input : {};
  return { name: (SCENE_ACTIONS.get(action) ?? RENDER)[tense], detail: typeof scene === "string" ? scene : null };
}
