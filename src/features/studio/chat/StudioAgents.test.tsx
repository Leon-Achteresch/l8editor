import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import type { ToolUseBlock } from "@/features/ai-chat/types/ai-chat";
import { useStudioStore } from "../lib/studio-store";
import { FILM, sampleProject, sampleRun, sampleThread, showStudio } from "../test/studio-samples";
import type { StudioThreadMeta } from "../types/studio-thread";
import { StudioAgents } from "./StudioAgents";

const CALL: ToolUseBlock = { type: "tool_use", id: "ruf", name: "delegate", input: { tasks: [{ title: "Eröffnung", task: "a" }, { title: "Schluss", task: "b" }] } };
const agent = (id: string, title: string, createdAt: number) => sampleThread(id, FILM, 1, { title, createdAt, parent: { thread: "schnitt", call: "ruf" } });
const loaded = (meta: StudioThreadMeta) => ({ ...meta, transcript: { messages: [{ role: "assistant" as const, content: [{ type: "text" as const, text: "Die Kamera fährt los.\nSzene: start" }] }], pendingResults: [], local: false }, queue: [], versions: [], answers: [{ end: 1, startedAt: 0, workedUntil: null, finishedAt: 65_000 }] });
const row = (name: string) => screen.getByRole("button", { name: new RegExp(`^${name}`) }).closest("li") as HTMLElement;

beforeEach(() => {
  const first = agent("eins", "Eröffnung", 1);
  const second = agent("zwei", "Schluss", 2);
  showStudio([sampleProject("Film", FILM, [sampleThread("schnitt", FILM, 5), first, second])]);
  useStudioStore.setState({
    activeThreadId: "schnitt", threads: { eins: loaded(first), zwei: { ...loaded(second), answers: [] } },
    background: { zwei: sampleRun("zwei", { place: "child", startedAt: Date.now(), live: { text: "", messages: [{ role: "assistant", content: [{ type: "tool_use", id: "p", name: "code_scene", input: { action: "preview" } }] }] } }) },
    openThread: vi.fn(async () => {}), openBeside: vi.fn(async () => {}), stopThread: vi.fn(async () => {}),
  });
});

it("shows what each subagent does, opens it, puts it beside and stops only the running one", async () => {
  const user = userEvent.setup();
  render(<StudioAgents call={CALL} result={undefined} running />);
  expect(row("Eröffnung, Fertig").textContent).toContain("Die Kamera fährt los.");
  expect(row("Eröffnung, Fertig").textContent).toContain("1:05");
  expect(within(row("Schluss, Arbeitet")).getByText("Szene wird angesehen …")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Eröffnung stoppen" })).toBeNull();
  await user.click(screen.getByRole("button", { name: "Schluss stoppen" }));
  expect(useStudioStore.getState().stopThread).toHaveBeenCalledExactlyOnceWith("zwei");
  await user.click(screen.getByRole("button", { name: "Schluss daneben öffnen" }));
  expect(useStudioStore.getState().openBeside).toHaveBeenCalledExactlyOnceWith("zwei");
  await user.click(screen.getByRole("button", { name: /^Eröffnung, Fertig/ }));
  expect(useStudioStore.getState().openThread).toHaveBeenCalledExactlyOnceWith("eins");
});

it("shows a subagent at work again when the user writes on in its chat", async () => {
  useStudioStore.setState({ background: {}, run: sampleRun("eins", { startedAt: Date.now() }) });
  render(<StudioAgents call={CALL} result={undefined} running={false} />);
  expect(row("Eröffnung, Arbeitet")).toBeTruthy();
  await userEvent.setup().click(screen.getByRole("button", { name: "Eröffnung stoppen" }));
  expect(useStudioStore.getState().stopThread).toHaveBeenCalledExactlyOnceWith("eins");
});

it("says when a subagent waits for a permission, and when it failed", () => {
  render(<StudioAgents call={CALL} result={undefined} running />);
  act(() => useStudioStore.setState({ approvals: [{ request: { id: "f", tool: "font", args: {}, expires_in_ms: 1 }, thread: "zwei", expiresAt: 1 }] }));
  expect(row("Schluss, Wartet auf dich")).toBeTruthy();
  act(() => useStudioStore.setState({ approvals: [], background: {}, problems: { zwei: { kind: "limit", message: "Kontingent leer" } } }));
  expect(row("Schluss, Nicht geklappt").textContent).toContain("Kontingent leer");
});

it("still tells the outcome after a restart, when only the result is left", () => {
  useStudioStore.setState({ projects: [], threads: {}, background: {} });
  const content = JSON.stringify({ results: [{ child: "eins", title: "Eröffnung", state: "done", text: "Steht.", scenes: ["start"], seconds: 30 }, { child: "zwei", title: "Schluss", state: "stopped", text: "", scenes: [], seconds: 4 }] });
  render(<StudioAgents call={CALL} result={{ type: "tool_result", tool_use_id: "ruf", content }} running={false} />);
  expect(row("Eröffnung, Fertig").textContent).toContain("Steht.");
  expect(row("Schluss, Gestoppt")).toBeTruthy();
  expect(screen.getByRole("button", { name: /^Eröffnung/ })).toHaveProperty("disabled", true);
});
