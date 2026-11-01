import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { PropertyPanel } from "./property-panel";
import type { PropertyContext, PropertyGroup } from "./types/properties";

const tree: PropertyGroup = { path: "", uid: 0, name: "Root", children: [{ path: "transform", uid: 1, name: "Transform", children: [
  { path: "transform/position", uid: 2, name: "Position", type: "vec2", value: [100,200], keys: [] },
  { path: "transform/opacity", uid: 3, name: "Opacity", type: "scalar", value: 50, keys: [{ time: 0.5, value: 50, in: "Linear", out: "Linear" }] },
] }] };
const base: PropertyContext = { comp: 8, layer: 9, time: 2, frameRate: 30, duration: 5, start: 1, stretch: 200, busy: false, execute: async () => true };

it("edits vector components and writes a key at the composition playhead", async () => {
  const user = userEvent.setup();
  const execute = vi.fn().mockResolvedValue(true);
  render(<PropertyPanel tree={tree} context={{ ...base, execute }} name="Title" />);
  const x = screen.getByRole("spinbutton", { name: "Position X" });
  await user.clear(x);
  await user.type(x, "320");
  await user.click(screen.getByRole("button", { name: "Position Keyframe setzen" }));
  expect(execute).toHaveBeenCalledWith("prop.addKey", { comp: 8, layer: 9, path: "transform/position", value: [320,200], time: 2, timeBase: "comp" });
});
it("refuses incomplete numbers instead of writing a zero", async () => {
  const user = userEvent.setup();
  const execute = vi.fn().mockResolvedValue(true);
  render(<PropertyPanel tree={tree} context={{ ...base, execute }} />);
  await user.clear(screen.getByRole("spinbutton", { name: "Position Y" }));
  await user.click(screen.getByRole("button", { name: "Position Keyframe setzen" }));
  expect(await screen.findByRole("alert")).toBeTruthy();
  expect(execute).not.toHaveBeenCalled();
});
it("navigates and eases a stretched key, then sends an atomic deletion", async () => {
  const user = userEvent.setup();
  const execute = vi.fn().mockResolvedValue(true);
  render(<PropertyPanel tree={tree} context={{ ...base, execute }} />);
  await user.click(screen.getByRole("button", { name: "Opacity Keyframe bei 2.000 Sekunden" }));
  expect(execute).toHaveBeenLastCalledWith("time.set", { time: 2, comp: 8 });
  await user.click(screen.getByText("1 Keyframes bearbeiten"));
  await user.click(screen.getByRole("button", { name: "Opacity Easy Ease bei 2.000 Sekunden" }));
  expect(execute).toHaveBeenLastCalledWith("engine.batch", expect.objectContaining({ steps: [
    expect.objectContaining({ command: "keys.select", params: expect.objectContaining({ timeBase: "layer" }) }),
    { command: "keys.easyEase", params: {} },
  ] }));
  await user.click(screen.getByRole("button", { name: "Opacity Keyframe bei 2.000 Sekunden löschen" }));
  expect(execute).toHaveBeenLastCalledWith("engine.batch", expect.objectContaining({ steps: [expect.anything(), { command: "keys.delete", params: {} }] }));
});
it("updates drafts after undo, time changes and layer changes", async () => {
  const execute = vi.fn().mockResolvedValue(true);
  const { rerender } = render(<PropertyPanel tree={tree} context={{ ...base, execute }} />);
  const next: PropertyGroup = { ...tree, children: [{ path: "transform", uid: 1, name: "Transform", children: [
    { path: "transform/opacity", uid: 3, name: "Opacity", type: "scalar", value: 80, keys: [] },
  ] }] };
  rerender(<PropertyPanel tree={next} context={{ ...base, time: 3, layer: 10, execute }} />);
  expect(screen.getByRole("spinbutton", { name: "Opacity" })).toHaveProperty("value", "80");
});
it("shows an empty selection state and prevents changes while an operation runs", () => {
  const { rerender } = render(<PropertyPanel tree={null} context={null} />);
  expect(screen.getByText(/Wähle eine Ebene/)).toBeTruthy();
  rerender(<PropertyPanel tree={tree} context={{ ...base, busy: true }} />);
  const panel = screen.getByRole("region", { name: "Ebeneneigenschaften" });
  for (const button of within(panel).getAllByRole("button")) expect(button.hasAttribute("disabled")).toBe(true);
});

it("resets unsaved scalar drafts on a seek without replacing their input or closing keyframe controls", async () => {
  const user = userEvent.setup();
  const { rerender } = render(<PropertyPanel tree={tree} context={base} />);
  const opacity = screen.getByRole("spinbutton", { name: "Opacity" });
  await user.clear(opacity);
  await user.type(opacity, "72");
  await user.click(screen.getByText("1 Keyframes bearbeiten"));
  rerender(<PropertyPanel tree={tree} context={{ ...base, time: 3 }} />);
  expect(screen.getByRole("spinbutton", { name: "Opacity" })).toBe(opacity);
  expect(opacity).toHaveProperty("value", "50");
  expect(screen.getByRole("button", { name: /1 Keyframes bearbeiten/ }).getAttribute("aria-expanded")).toBe("true");
});

it("applies values through the compact field action and keeps Enter-to-save working", async () => {
  const user = userEvent.setup();
  const execute = vi.fn().mockResolvedValue(true);
  render(<PropertyPanel tree={tree} context={{ ...base, execute }} />);
  const opacity = screen.getByRole("spinbutton", { name: "Opacity" });
  await user.clear(opacity);
  await user.type(opacity, "64");
  await user.click(screen.getByRole("button", { name: "Opacity übernehmen" }));
  expect(execute).toHaveBeenLastCalledWith("prop.set", { comp: 8, layer: 9, path: "transform/opacity", value: 64, time: 2, timeBase: "comp" });
  await user.clear(opacity);
  await user.type(opacity, "72{Enter}");
  expect(execute).toHaveBeenLastCalledWith("prop.set", { comp: 8, layer: 9, path: "transform/opacity", value: 72, time: 2, timeBase: "comp" });
});
