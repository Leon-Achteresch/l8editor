import { expect, it } from "vitest";
import { SUGGESTIONS } from "./suggestions";

const tasks = import.meta.glob<{ prompt: string }>("../../../../tests/agent-evals/tasks/*.json", { eager: true, import: "default" });

it("offers only requests that an eval covers word for word", () => {
  const prompts = Object.values(tasks).map((task) => task.prompt);
  expect(Object.values(SUGGESTIONS).flat().filter((suggestion) => !prompts.includes(suggestion))).toEqual([]);
});
