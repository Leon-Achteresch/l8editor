import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { mockIPC, clearMocks } from "@tauri-apps/api/mocks";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { PropertyField } from "../../inspector/PropertyField";
import { MotionProvider } from "@/providers/motion-provider";
import { peakFixturePlan, peakFixtureProperty, peakFixtureTarget } from "./test/peak-fixture";
import type { PropertyContext } from "../../inspector/types/properties";

const execute = vi.fn();
const previewIpc = vi.fn();
const context: PropertyContext = {
  projectGeneration: 1, revision: 2, comp: 1, layer: 2, time: 1, frameRate: 25,
  duration: 10, start: 0, stretch: 100, busy: false, selectedLayerCount: 1, execute,
};
const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

function view(next: Partial<PropertyContext> = {}, property = peakFixtureProperty) {
  return <QueryClientProvider client={client}><MotionProvider>
    <div className="editor"><PropertyField property={property} context={{ ...context, ...next }} /></div>
  </MotionProvider></QueryClientProvider>;
}

beforeEach(() => {
  Object.defineProperty(window, "isTauri", { value: true, configurable: true });
  execute.mockReset().mockResolvedValue(true);
  previewIpc.mockReset().mockImplementation(({ params }) => peakFixturePlan(params));
  mockIPC((command, args) => {
    if (command !== "l8engine_call") throw new Error("Unerwarteter IPC-Aufruf");
    return previewIpc(args);
  });
});
afterEach(() => {
  clearMocks();
  client.clear();
});

const launcher = () => screen.getByRole("button", { name: "Puls für Rotation" });
const plan = () => screen.findByRole("region", { name: "Pulsplan" });
const check = () => screen.getByRole("button", { name: "Puls prüfen" });
const confirm = () => screen.getByRole("checkbox", { name: "Drei geprüfte Keyframes gemeinsam setzen" });
const apply = () => screen.getByRole("button", { name: "Puls anwenden" });

async function open() {
  const user = userEvent.setup();
  await user.click(launcher());
  await screen.findByRole("dialog");
  return user;
}

it("previews the rounded pulse through IPC, then sends exactly one confirmed plan from the Inspector", async () => {
  render(view());
  const user = await open();
  expect(previewIpc).not.toHaveBeenCalled();
  await user.click(check());
  await plan();
  expect(screen.getByRole("row", { name: "Peak 1,48 32" })).toBeTruthy();
  expect(apply()).toHaveProperty("disabled", true);
  expect(execute).not.toHaveBeenCalled();
  const settings = { startSeconds: 1, durationSeconds: 1, peakFraction: 0.5, delta: [20] };
  const params = { target: peakFixtureTarget, settings };
  expect(previewIpc).toHaveBeenCalledExactlyOnceWith({ command: "anim.peakPlan", params });
  await user.click(confirm());
  await user.dblClick(apply());
  expect(execute).toHaveBeenCalledExactlyOnceWith("anim.applyPeakPattern", {
    ...params, expectedPlan: peakFixturePlan(params), confirmPattern: true,
  });
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});

it("withdraws confirmation after edits, shows a no-op and restores keyboard focus on cancel", async () => {
  render(view());
  const user = userEvent.setup();
  launcher().focus();
  await user.keyboard("{Enter}");
  await user.click(check());
  await plan();
  await user.click(confirm());
  fireEvent.change(screen.getByRole("spinbutton", { name: "Ausschlag (Grad)" }), { target: { value: "0" } });
  expect(screen.queryByRole("region", { name: "Pulsplan" })).toBeNull();
  await user.click(check());
  await screen.findByText("Keine Änderung nötig.");
  expect(screen.queryByRole("button", { name: "Puls anwenden" })).toBeNull();
  await user.keyboard("{Escape}");
  await waitFor(() => expect(document.activeElement).toBe(launcher()));
  expect(execute).not.toHaveBeenCalled();
});

it("shows native conflicts, recovers on preview and requires a new plan after a failed apply", async () => {
  previewIpc.mockRejectedValueOnce("Im Pulsbereich liegen bereits Keyframes.");
  render(view());
  const user = await open();
  await user.click(check());
  expect((await screen.findByRole("alert")).textContent).toContain("bereits Keyframes");
  await user.click(check());
  await plan();
  execute.mockResolvedValueOnce(false);
  await user.click(confirm());
  await user.click(apply());
  expect((await screen.findByRole("alert")).textContent).toContain("Prüfe den Bereich erneut");
  expect(screen.queryByRole("region", { name: "Pulsplan" })).toBeNull();
});

it("rejects malformed or mismatched native plans", async () => {
  const params = { target: peakFixtureTarget, settings: { startSeconds: 1, durationSeconds: 1, peakFraction: 0.5, delta: [20] } };
  const result = peakFixturePlan(params);
  previewIpc.mockResolvedValueOnce({ ...result, rows: [{ ...result.rows[0], layerTick: "garbage" }, ...result.rows.slice(1)] });
  previewIpc.mockResolvedValueOnce({ ...result, target: { ...result.target, prop: 7 } });
  render(view());
  const user = await open();
  await user.click(check());
  expect((await screen.findByRole("alert")).textContent).toContain("ungültigen Pulsplan");
  await user.click(check());
  expect((await screen.findByRole("alert")).textContent).toContain("anderen Einstellungen");
  expect(execute).not.toHaveBeenCalled();
});

it("discards a pending preview on project/selection changes without reopening on return", async () => {
  let reply: (value: unknown) => void = () => {};
  previewIpc.mockImplementationOnce(() => new Promise((resolve) => { reply = resolve; }));
  const { rerender } = render(view());
  const user = await open();
  await user.click(check());
  rerender(view({ projectGeneration: 2, selectedLayerCount: 2 }));
  expect(launcher()).toHaveProperty("disabled", true);
  await act(async () => reply(peakFixturePlan(previewIpc.mock.calls[0]?.[0].params)));
  rerender(view());
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(execute).not.toHaveBeenCalled();
});

it("blocks closing and repeat actions during Apply and forgets consent after a revision change", async () => {
  let finish: (ok: boolean) => void = () => {};
  execute.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
  const { rerender } = render(view());
  const user = await open();
  await user.click(check());
  await plan();
  await user.click(confirm());
  await user.click(apply());
  await user.keyboard("{Escape}");
  expect(screen.getByRole("dialog")).toBeTruthy();
  expect(apply()).toHaveProperty("disabled", true);
  rerender(view({ revision: 3 }));
  await user.click(launcher());
  await act(async () => finish(true));
  expect(screen.getByRole("dialog")).toBeTruthy();
  expect(screen.queryByRole("region", { name: "Pulsplan" })).toBeNull();
  expect(execute).toHaveBeenCalledTimes(1);
});

it("blocks invalid input and pending Inspector drafts", async () => {
  render(view());
  const user = await open();
  const duration = screen.getByRole("spinbutton", { name: "Dauer (s)" });
  fireEvent.change(duration, { target: { value: "0" } });
  expect(check()).toHaveProperty("disabled", true);
  fireEvent.change(duration, { target: { value: "1" } });
  const draft = screen.getByRole("spinbutton", { name: "Rotation" , hidden: true });
  fireEvent.change(draft, { target: { value: "8" } });
  await user.click(check());
  expect((await screen.findByRole("alert")).textContent).toContain("Offene Eingabe zuerst");
  expect(previewIpc).not.toHaveBeenCalled();
});

it("leaves unsupported properties without an entry and disables locked or busy targets", () => {
  const { rerender } = render(view({ busy: true }));
  expect(launcher()).toHaveProperty("disabled", true);
  rerender(view({ locked: true }));
  expect(launcher()).toHaveProperty("disabled", true);
  rerender(view({}, { ...peakFixtureProperty, path: "timeRemap" }));
  expect(screen.queryByRole("button", { name: "Puls für Rotation" })).toBeNull();
  rerender(view({}, { ...peakFixtureProperty, expression: "value" }));
  expect(screen.queryByRole("button", { name: "Puls für Rotation" })).toBeNull();
});
