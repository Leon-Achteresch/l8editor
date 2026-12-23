import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LazyMotion, domAnimation } from "motion/react";
import { beforeEach, expect, it, vi } from "vitest";
import { KeyframeAssistDialog } from "./KeyframeAssistDialog";
import type { KeyframeAssistMode } from "./types/keyframe-assist";

const mocks = vi.hoisted(() => ({ engineCall: vi.fn() }));
vi.mock("../../lib/engine", () => ({ engineCall: mocks.engineCall }));

const execute = vi.fn();
const onOpenChange = vi.fn();
const curve = (values: number[]) => values.map((value, index) => ({ time: index / 10, value: [value] }));
const preview = { properties: [{ layer: 2, prop: 9, layerName: "Logo", name: "Opacity", path: "transform/opacity", keysBefore: 5, keysAfter: 2, before: curve([0, 3, 1, 4, 2]), after: curve([0, 1, 2, 3, 4]) }] };

beforeEach(() => {
  execute.mockReset().mockResolvedValue(true);
  onOpenChange.mockReset();
  mocks.engineCall.mockReset().mockResolvedValue(preview);
});

function setup(mode: KeyframeAssistMode, selectedKeyCount = 5) {
  render(<LazyMotion features={domAnimation}>
    <KeyframeAssistDialog mode={mode} open onOpenChange={onOpenChange} selectedKeyCount={selectedKeyCount} execute={execute} />
  </LazyMotion>);
  return userEvent.setup();
}

const button = (name: string) => screen.getByRole("button", { name });

it("previews the smoothed curve, then applies the same tolerance in one command", async () => {
  const user = setup("smooth");
  fireEvent.change(screen.getByRole("spinbutton", { name: "Toleranz" }), { target: { value: "2.5" } });
  expect(button("Anwenden")).toHaveProperty("disabled", true);
  await user.click(button("Vorschau"));
  expect(mocks.engineCall).toHaveBeenCalledExactlyOnceWith("keys.smooth", { tolerance: 2.5, preview: true });
  expect(await screen.findByRole("img", { name: "Kurve Deckkraft: vorher und nachher" })).toBeTruthy();
  expect(screen.getByText("Logo · Deckkraft: 5 → 2 Keyframes")).toBeTruthy();
  expect(execute).not.toHaveBeenCalled();
  await user.click(button("Anwenden"));
  expect(execute).toHaveBeenCalledExactlyOnceWith("keys.smooth", { tolerance: 2.5 });
  await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
});

it("passes frequency and strength for wiggle and drops the preview after an edit", async () => {
  const user = setup("wiggle");
  fireEvent.change(screen.getByRole("spinbutton", { name: "Frequenz (pro s)" }), { target: { value: "8" } });
  fireEvent.change(screen.getByRole("spinbutton", { name: "Stärke" }), { target: { value: "20" } });
  await user.click(button("Vorschau"));
  expect(mocks.engineCall).toHaveBeenCalledExactlyOnceWith("keys.wiggle", { apply: "temporal", frequency: 8, magnitude: 20, preview: true });
  await screen.findByRole("img");
  fireEvent.change(screen.getByRole("spinbutton", { name: "Stärke" }), { target: { value: "30" } });
  expect(screen.queryByRole("img")).toBeNull();
  expect(button("Anwenden")).toHaveProperty("disabled", true);
  fireEvent.change(screen.getByRole("spinbutton", { name: "Frequenz (pro s)" }), { target: { value: "0" } });
  expect(button("Vorschau")).toHaveProperty("disabled", true);
});

it("explains an empty selection and asks the engine nothing", () => {
  setup("smooth", 0);
  expect(screen.getByRole("alert").textContent).toContain("mindestens 3 Keyframes");
  expect(button("Vorschau")).toHaveProperty("disabled", true);
  expect(mocks.engineCall).not.toHaveBeenCalled();
});

it("cancels after a preview without changing anything", async () => {
  const user = setup("smooth");
  await user.click(button("Vorschau"));
  await screen.findByRole("img");
  await user.keyboard("{Escape}");
  expect(onOpenChange).toHaveBeenCalledWith(false);
  expect(execute).not.toHaveBeenCalled();
});

it("shows engine errors from the preview", async () => {
  mocks.engineCall.mockRejectedValueOnce(new Error("select at least 3 keyframes of a property"));
  const user = setup("smooth");
  await user.click(button("Vorschau"));
  expect((await screen.findByRole("alert")).textContent).toContain("at least 3 keyframes");
  expect(execute).not.toHaveBeenCalled();
});
