import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { EditorActivityContext } from "../lib/editor-activity-context";
import { createLiveValue } from "../playback/lib/live-value";
import { PropertyPanel } from "./PropertyPanel";
import { filterProperties } from "./lib/filter-properties";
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
it("chooses the layer of an effect value by name", async () => {
  const user = userEvent.setup();
  const execute = vi.fn().mockResolvedValue(true);
  const map: PropertyGroup = { path: "", uid: 0, name: "Root", children: [{ path: "transform", uid: 1, name: "Transform", children: [
    { path: "effects/#1/map", uid: 4, name: "Karte", type: "layer", value: 12, keys: [] },
  ] }] };
  render(<PropertyPanel tree={map} context={{ ...base, execute, layers: [{ id: 9, name: "Titel" }, { id: 12, name: "Bild" }] }} />);
  const field = screen.getByRole("combobox", { name: "Karte" });
  expect(field.textContent).toBe("2. Bild");
  await user.click(field);
  await user.click(await screen.findByRole("option", { name: "Keine" }));
  expect(execute).toHaveBeenCalledWith("prop.set", { comp: 8, layer: 9, path: "effects/#1/map", value: null, time: 2, timeBase: "comp" });
});
it("opens and focuses a revealed effect and leaves its neighbours closed", () => {
  const scrollIntoView = vi.fn();
  Element.prototype.scrollIntoView = scrollIntoView;
  const effect = (uid: number, name: string): PropertyGroup => ({ path: `effects/#${uid}`, uid, name, children: [] });
  const layer: PropertyGroup = { path: "", uid: 0, name: "Root", children: [{ path: "effects", uid: 1, name: "Effekte", children: [effect(2, "Leuchten"), effect(3, "Unschärfe")] }] };
  const { rerender } = render(<PropertyPanel tree={layer} context={base} />);
  expect(screen.queryByRole("button", { name: "Unschärfe" })).toBeNull();
  rerender(<PropertyPanel tree={layer} context={base} reveal={{ uid: 3, run: 1 }} />);
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Unschärfe" }));
  expect(screen.getByRole("button", { name: "Unschärfe" }).getAttribute("aria-expanded")).toBe("true");
  expect(screen.getByRole("button", { name: "Leuchten" }).getAttribute("aria-expanded")).toBe("false");
  expect(scrollIntoView).toHaveBeenCalledOnce();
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
  expect(execute).toHaveBeenLastCalledWith("engine.batch", { label: "Select Keyframe", steps: [
    { command: "keys.select", params: { comp: 8, keys: [{ layer: 9, prop: "transform/opacity", time: .5 }], timeBase: "layer", selectProperties: true } },
    { command: "time.set", params: { time: 2, comp: 8 } },
  ] });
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
  expect(screen.queryByText(/Wähle eine Ebene|Werte bei/)).toBeNull();
  const panel = screen.getByRole("region", { name: "Ebeneneigenschaften" });
  for (const field of within(panel).getAllByRole("spinbutton")) expect(field).toHaveProperty("readOnly", true);
  expect(within(panel).getByRole("button", { name: "Opacity übernehmen" })).toHaveProperty("disabled", true);
  expect(within(panel).getByRole("button", { name: "Position Keyframe setzen" })).toHaveProperty("disabled", true);
  expect(within(panel).getByRole("button", { name: "Transform" }).hasAttribute("disabled")).toBe(false);
});

it("names a locked layer as the reason its fields are read-only", () => {
  const { rerender } = render(<PropertyPanel tree={tree} context={base} />);
  expect(screen.queryByText("Ebene gesperrt")).toBeNull();
  rerender(<PropertyPanel tree={tree} context={{ ...base, busy: true, locked: true }} />);
  expect(screen.getByRole("status").textContent).toBe("Ebene gesperrt");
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


it("preserves scalar and vector inputs, focus and keyframe disclosures across engine updates", async () => {
  const user = userEvent.setup();
  const { rerender } = render(<PropertyPanel tree={tree} context={base} />);
  const opacity = screen.getByRole("spinbutton", { name: "Opacity" });
  const x = screen.getByRole("spinbutton", { name: "Position X" });
  await user.click(screen.getByText("1 Keyframes bearbeiten"));
  await user.click(x);
  const updated: PropertyGroup = { ...tree, children: [{ path: "transform", uid: 1, name: "Transform", children: [
    { path: "transform/position", uid: 2, name: "Position", type: "vec2", value: [320,400], keys: [] },
    { path: "transform/opacity", uid: 3, name: "Opacity", type: "scalar", value: 80, keys: [{ time: .5, value: 80, in: "Linear", out: "Linear" }] },
  ] }] };
  rerender(<PropertyPanel tree={updated} context={base} />);
  expect(screen.getByRole("spinbutton", { name: "Position X" })).toBe(x);
  expect(screen.getByRole("spinbutton", { name: "Opacity" })).toBe(opacity);
  expect(document.activeElement).toBe(x);
  expect(x).toHaveProperty("value", "320");
  expect(opacity).toHaveProperty("value", "80");
  expect(screen.getByRole("button", { name: "1 Keyframes bearbeiten" }).getAttribute("aria-expanded")).toBe("true");
  await user.clear(x);
  await user.type(x, "999");
  rerender(<PropertyPanel tree={updated} context={{ ...base, time: 3 }} />);
  expect(screen.getByRole("spinbutton", { name: "Position X" })).toBe(x);
  expect(x).toHaveProperty("value", "320");
});

it("reports failed writes while retaining the entered value for retry", async () => {
  const user = userEvent.setup();
  const execute = vi.fn().mockResolvedValue(false);
  render(<PropertyPanel tree={tree} context={{ ...base, execute }} />);
  const opacity = screen.getByRole("spinbutton", { name: "Opacity" });
  await user.clear(opacity);
  await user.type(opacity, "72{Enter}");
  expect(await screen.findByRole("alert")).toHaveProperty("textContent", "Wert konnte nicht übernommen werden.");
  expect(opacity).toHaveProperty("value", "72");
});


it("commits on field exit and keeps read-only inputs focused while saving", async () => {
  const user = userEvent.setup();
  const execute = vi.fn().mockResolvedValue(true);
  const { rerender } = render(<PropertyPanel tree={tree} context={{ ...base, execute }} />);
  const opacity = screen.getByRole("spinbutton", { name: "Opacity" });
  await user.clear(opacity);
  await user.type(opacity, "64");
  await user.click(screen.getByRole("spinbutton", { name: "Position X" }));
  expect(execute).toHaveBeenCalledExactlyOnceWith("prop.set", { comp: 8, layer: 9, path: "transform/opacity", value: 64, time: 2, timeBase: "comp" });
  await user.click(opacity);
  rerender(<PropertyPanel tree={tree} context={{ ...base, busy: true, execute }} />);
  expect(document.activeElement).toBe(opacity);
  expect(opacity).toHaveProperty("readOnly", true);
});

it("accepts a number to its last digit while another command is running", async () => {
  const user = userEvent.setup();
  const execute = vi.fn().mockResolvedValue(true);
  const running = createLiveValue(false);
  const panel = (busy: boolean) => <EditorActivityContext value={running}><PropertyPanel tree={tree} context={{ ...base, busy, execute }} /></EditorActivityContext>;
  const { rerender } = render(panel(false));
  const opacity = screen.getByRole("spinbutton", { name: "Opacity" });
  await user.clear(opacity);
  await user.type(opacity, "9");
  running.set(true);
  rerender(panel(true));
  await user.type(opacity, "0");
  await user.tab();
  await user.click(screen.getByRole("spinbutton", { name: "Position X" }));
  expect(execute).toHaveBeenCalledExactlyOnceWith("prop.set", { comp: 8, layer: 9, path: "transform/opacity", value: 90, time: 2, timeBase: "comp" });
  expect(screen.getByRole("spinbutton", { name: "Position X" })).toHaveProperty("readOnly", true);
});

it("discards scalar and incomplete vector drafts with Escape without writing", async () => {
  const user = userEvent.setup();
  const execute = vi.fn().mockResolvedValue(true);
  render(<PropertyPanel tree={tree} context={{ ...base, execute }} />);
  const opacity = screen.getByRole("spinbutton", { name: "Opacity" });
  await user.clear(opacity);
  await user.type(opacity, "72{Escape}");
  expect(opacity).toHaveProperty("value", "50");
  const x = screen.getByRole("spinbutton", { name: "Position X" });
  await user.clear(x);
  await user.keyboard("{Escape}");
  expect(screen.getByRole("spinbutton", { name: "Position X" })).toBe(x);
  expect(x).toHaveProperty("value", "100");
  expect(execute).not.toHaveBeenCalled();
});


it("navigates reversed layer keys using their stored time and blocks keys outside the composition", async () => {
  const execute = vi.fn().mockResolvedValue(true);
  const user = userEvent.setup();
  const { rerender } = render(<PropertyPanel tree={tree} context={{ ...base, start: 3, stretch: -200, execute }} />);
  await user.click(screen.getByRole("button", { name: "Opacity Keyframe bei 2.000 Sekunden" }));
  expect(execute).toHaveBeenCalledExactlyOnceWith("engine.batch", expect.objectContaining({ steps: [
    { command: "keys.select", params: { comp: 8, keys: [{ layer: 9, prop: "transform/opacity", time: .5 }], timeBase: "layer", selectProperties: true } },
    { command: "time.set", params: { comp: 8, time: 2 } },
  ] }));
  rerender(<PropertyPanel tree={tree} context={{ ...base, start: -2, stretch: 100, execute }} />);
  const outside = screen.getByRole("button", { name: "Opacity Keyframe bei -1.500 Sekunden" });
  expect(outside).toHaveProperty("disabled", true);
  await user.click(outside);
  expect(execute).toHaveBeenCalledTimes(1);
});

it("reopens the group when navigating to another exact property after collapsing a previous result", async () => {
  const user = userEvent.setup();
  const view = render(<PropertyPanel tree={filterProperties(tree, "path:transform/position")} context={base} expanded revealPath="transform/position" />);
  expect(screen.getByLabelText("Position X")).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Transform" }));
  await waitFor(() => expect(screen.queryByRole("spinbutton", { name: "Position X" })).toBeNull());
  view.rerender(<PropertyPanel tree={filterProperties(tree, "path:transform/opacity")} context={base} expanded revealPath="transform/opacity" />);
  expect(screen.getByRole("spinbutton", { name: "Opacity" })).toBeTruthy();
});
