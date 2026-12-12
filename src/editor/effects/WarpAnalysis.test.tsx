import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { WarpAnalysis } from "./WarpAnalysis";
import type { PropertyContext } from "../inspector/types/properties";

const engine = vi.hoisted(() => ({ status: {} as Record<string, unknown>, call: vi.fn() }));
vi.mock("../lib/engine", () => ({ engineCall: engine.call }));

const idle = { running: false, progress: null, layer: 3, effect: 42, analyzed: false, pending: false };

function context(execute: PropertyContext["execute"]): PropertyContext {
  return { comp: 1, layer: 3, time: 0, frameRate: 30, duration: 10, start: 0, stretch: 1, busy: false, execute };
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  engine.status = idle;
  engine.call.mockReset();
  engine.call.mockImplementation((command: string) => {
    if (command === "warp.status") return Promise.resolve(engine.status);
    if (command === "warp.cancel") { engine.status = { ...idle, progress: { step: 1, done: 4, total: 10, cancelled: true } }; return Promise.resolve({ stopped: true }); }
    return Promise.reject(new Error(`unexpected ${command}`));
  });
});

afterEach(() => vi.useRealTimers());

it("starts the analysis, shows progress and reloads the project when it is done", async () => {
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  const execute = vi.fn(async (command: string) => {
    if (command === "warp.analyze") engine.status = { ...idle, running: true, progress: { step: 1, done: 3, total: 12, cancelled: false } };
    return true;
  });
  render(<WarpAnalysis effect={{ uid: 42 }} context={context(execute)} />);
  await user.click(await screen.findByRole("button", { name: "Analysieren" }));
  expect(execute).toHaveBeenCalledWith("warp.analyze", { comp: 1, layer: 3, effect: 42 });
  await act(async () => { await vi.advanceTimersByTimeAsync(300); });
  expect(screen.getByRole("status").textContent).toContain("Analysieren … 25 %");
  engine.status = { ...idle, analyzed: true, frames: 12 };
  await act(async () => { await vi.advanceTimersByTimeAsync(300); });
  expect(execute).toHaveBeenCalledWith("project.summary");
  expect(await screen.findByText("Analysiert · 12 Frames")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Neu analysieren" })).toBeTruthy();
});

it("cancels a running analysis without writing a result", async () => {
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  const execute = vi.fn(async (command: string) => {
    if (command === "warp.analyze") engine.status = { ...idle, running: true, progress: { step: 2, done: 1, total: 2, cancelled: false } };
    return true;
  });
  render(<WarpAnalysis effect={{ uid: 42 }} context={context(execute)} />);
  await user.click(await screen.findByRole("button", { name: "Analysieren" }));
  await act(async () => { await vi.advanceTimersByTimeAsync(300); });
  expect(screen.getByRole("status").textContent).toContain("Stabilisieren");
  await user.click(screen.getByRole("button", { name: "Abbrechen" }));
  expect(engine.call).toHaveBeenCalledWith("warp.cancel");
  await act(async () => { await vi.advanceTimersByTimeAsync(300); });
  expect(await screen.findByText("Noch nicht analysiert")).toBeTruthy();
});

it("reports a failed start", async () => {
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  render(<WarpAnalysis effect={{ uid: 42 }} context={context(vi.fn(async () => false))} />);
  await user.click(await screen.findByRole("button", { name: "Analysieren" }));
  expect((await screen.findByRole("alert")).textContent).toContain("Analyse konnte nicht gestartet werden.");
});

it("follows an analysis that was started elsewhere", async () => {
  engine.status = { ...idle, running: true, progress: { step: 1, done: 6, total: 12, cancelled: false } };
  const execute = vi.fn(async () => true);
  render(<WarpAnalysis effect={{ uid: 42 }} context={context(execute)} />);
  expect((await screen.findByRole("status")).textContent).toContain("50 %");
  engine.status = { ...idle, analyzed: true, frames: 12 };
  await act(async () => { await vi.advanceTimersByTimeAsync(300); });
  expect(execute).toHaveBeenCalledWith("project.summary");
});

it("names the reason when the analysis fails", async () => {
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  const execute = vi.fn(async (command: string) => {
    if (command === "warp.analyze") engine.status = { ...idle, outcome: { step: 1, done: 0, total: 12, cancelled: false, error: "too few features" } };
    return true;
  });
  render(<WarpAnalysis effect={{ uid: 42 }} context={context(execute)} />);
  await user.click(await screen.findByRole("button", { name: "Analysieren" }));
  expect((await screen.findByRole("alert")).textContent).toContain("Analyse fehlgeschlagen: too few features");
});
