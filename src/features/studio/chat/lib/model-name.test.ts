import { expect, it } from "vitest";
import { modelName } from "./model-name";

it("calls well-known models what people call them", () => {
  const names = {
    sonnet: "Claude Sonnet", opus: "Claude Opus", haiku: "Claude Haiku",
    "claude-sonnet-5-5": "Claude Sonnet 5.5", "claude-opus-4-1-20250805": "Claude Opus 4.1", "claude-sonnet-4-20250514": "Claude Sonnet 4", "claude-3-5-haiku-latest": "Claude Haiku 3.5",
    "gpt-5.5": "GPT-5.5", "gpt-5.5-mini": "GPT-5.5 mini", "gpt-5.1-codex-max": "GPT-5.1 Codex Max", "gpt-4o": "GPT-4o",
  };
  for (const [id, name] of Object.entries(names)) expect(modelName(id, Object.keys(names)), id).toBe(name);
});

it("keeps names it does not know and names that would be mixed up", () => {
  for (const id of ["llama3.2:3b", "gpt-oss:20b", "gpt-5.5-preview", "sonnet-klein", "mistral-large", "constructor"]) expect(modelName(id, [id])).toBe(id);
  const twins = ["claude-sonnet-4-20250514", "claude-sonnet-4-latest"];
  expect(twins.map((id) => modelName(id, twins))).toEqual(twins);
});
