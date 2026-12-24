import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { AiToolSteps } from "./AiToolSteps";
import { DECLINED, STEP_LIMIT, UNANSWERED } from "./lib/tool-outcome";
import type { ToolResultBlock } from "./types/ai-chat";

const call = (id: string, name = "command_run") => ({ type: "tool_use" as const, id, name, input: {} });
const results = (entries: Record<string, [string, boolean]>) => new Map<string, ToolResultBlock>(Object.entries(entries).map(([id, [content, is_error]]) => [id, { type: "tool_result", tool_use_id: id, content, is_error }]));

it("does not tick off a batch in which a step failed", () => {
  render(<AiToolSteps calls={[{ ...call("a", "command_batch"), input: { steps: [{ id: "comp.new" }, { id: "x.y" }, { id: "engine.batch", params: { steps: [{ id: "comp.new" }, { id: "time.set" }] } }] } }]} results={results({ a: ['{"completed":1,"failed":1,"results":[{"ok":true},{"ok":false,"error":"unknown command"}]}', false] })} running={false} />);
  expect(screen.queryByLabelText("Ausgeführt")).toBeNull();
  expect(screen.getByRole("listitem").textContent).toContain("Geklappt: 1 von 3 Schritten.");
});

it("counts declined steps apart from failed ones and explains the step limit", () => {
  render(<AiToolSteps calls={["a", "b", "c", "d"].map((id) => call(id))} results={results({ a: ["{}", false], b: [DECLINED, true], c: ["kaputt", true], d: [STEP_LIMIT, true] })} running={false} />);
  expect(screen.getByRole("button", { name: /4 Schritte, 2 fehlgeschlagen, 1 abgelehnt/ })).toBeTruthy();
  expect(screen.getByText(/zu viele Schritte auf einmal/)).toBeTruthy();
});

it("does not call an unanswered question a refusal", () => {
  render(<AiToolSteps calls={[call("a")]} results={results({ a: [UNANSWERED, true] })} running={false} />);
  expect(screen.getByRole("listitem").textContent).toContain("blieb eine Minute unbeantwortet");
  expect(screen.getByText(/fragt die KI noch einmal/)).toBeTruthy();
});

it("explains the step limit for a short list too", () => {
  render(<AiToolSteps calls={[call("a")]} results={results({ a: [STEP_LIMIT, true] })} running={false} />);
  expect(screen.getByText(/zu viele Schritte auf einmal/)).toBeTruthy();
});
