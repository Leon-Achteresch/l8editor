import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { expect, it, vi } from "vitest";
import { LayerTimeline } from "./LayerTimeline";
import type { LayerTimelineProps } from "./types/row";
import { useGuideStore } from "@/features/guide/lib/guide-store";
import type { PropertyGroup } from "../inspector/types/properties";

const tree: PropertyGroup = { uid: 1, path: "", name: "Layer", children: [
  { uid: 2, path: "transform", name: "Transform", children: [
    { uid: 3, path: "transform/opacity", name: "Opacity", type: "scalar", value: 80, keys: [{ time: .5, value: 80, in: "linear", out: "linear" }] },
  ] },
] };
const comp: NonNullable<LayerTimelineProps["comp"]> = { id: 1, name: "Intro", width: 640, height: 360, duration: 5, frameRate: 30, layers: [
  { id: 7, name: "Title", type: "Text", in: 0, out: 4, start: 1, stretch: 200, parent: null, label: "Red", switches: { video: true, locked: false } },
  { id: 8, name: "Shape", type: "Shape", in: 1, out: 5, start: 0, stretch: 100, label: "Blue", switches: { shy: true } },
  { id: 9, name: "Background", type: "Solid", in: 0, out: 5, start: 0, stretch: 100 },
] };

const SLOW_MACHINE_MS = 15_000;

function setup(overrides: Partial<LayerTimelineProps> = {}) {
  const execute = vi.fn().mockResolvedValue(true);
  const props = { comp, time: 1, selectedLayers: [7], propertyTree: tree, busy: false, execute, ...overrides };
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = render(<QueryClientProvider client={client}><LayerTimeline {...props} /></QueryClientProvider>);
  return { ...view, execute, user: userEvent.setup(), props };
}

it("selects, extends and toggles the original layer stack selection", async () => {
  const { execute } = setup();
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Shape" }), { metaKey: true }); });
  expect(execute).toHaveBeenLastCalledWith("layer.select", { layers: [7, 8] });
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Background" }), { shiftKey: true }); });
  expect(execute).toHaveBeenLastCalledWith("layer.select", { layers: [7, 8, 9] });
  fireEvent.click(screen.getByRole("button", { name: "Title" }), { ctrlKey: true });
  expect(execute).toHaveBeenLastCalledWith("layer.select", { layers: [] });
});

it("adds quick toggles to the selection that is still being applied", () => {
  const { execute } = setup();
  fireEvent.click(screen.getByRole("button", { name: "Shape" }), { ctrlKey: true });
  fireEvent.click(screen.getByRole("button", { name: "Background" }), { ctrlKey: true });
  expect(execute).toHaveBeenLastCalledWith("layer.select", { layers: [7, 8, 9] });
});

it("offers scene detection only for one selected video source", () => {
  const footage = { ...comp.layers[0], id: 12, name: "Video", type: "Footage" };
  const { rerender } = setup({ comp: { ...comp, layers: [footage] }, selectedLayers: [12] });
  expect(screen.getByRole("button", { name: "Szenen erkennen" })).toBeTruthy();
  rerender(<QueryClientProvider client={new QueryClient()}><LayerTimeline {...{ comp: { ...comp, layers: [{ ...footage, audioOnly: true }] }, time: 1, selectedLayers: [12], propertyTree: tree, busy: false, execute: vi.fn() }} /></QueryClientProvider>);
  expect(screen.queryByRole("button", { name: "Szenen erkennen" })).toBeNull();
});

it("extends a filtered range from the original anchor without selecting hidden rows", () => {
  const { execute } = setup({ selectedLayers: [9], comp: { ...comp, layers: [
    { ...comp.layers[0], name: "Titel oben" }, comp.layers[1], { ...comp.layers[2], name: "Titel unten" },
  ] } });
  fireEvent.change(screen.getByRole("searchbox", { name: "Ebenen suchen" }), { target: { value: "Titel" } });
  fireEvent.click(screen.getByRole("button", { name: "Titel oben" }), { shiftKey: true });
  expect(execute).toHaveBeenLastCalledWith("layer.select", { layers: [9, 7] });
});

it("starts a new range at the clicked layer when the anchor is hidden", async () => {
  const { execute, user } = setup({ selectedLayers: [8] });
  await user.click(screen.getByRole("button", { name: "Schüchterne Ebenen ausblenden" }));
  fireEvent.click(screen.getByRole("button", { name: "Background" }), { shiftKey: true });
  expect(execute).toHaveBeenLastCalledWith("layer.select", { layers: [9] });
});

it("sends layer switches for the selected layers and supports Alt isolation", () => {
  const { execute } = setup({ selectedLayers: [7, 8] });
  fireEvent.click(screen.getByRole("button", { name: "Sichtbarkeit: Title" }));
  expect(execute).toHaveBeenLastCalledWith("layer.setSwitch", { layers: [7, 8], switch: "video", value: false });
  fireEvent.click(screen.getByRole("button", { name: "Solo: Title" }), { altKey: true });
  expect(execute).toHaveBeenLastCalledWith("layer.setSwitch", { layers: [7, 8], switch: "solo", others: true });
});

it("changes parents and blending modes through engine commands", async () => {
  const { user, execute } = setup();
  await user.click(screen.getByRole("combobox", { name: "Title übergeordnete Ebene" }));
  await user.click(screen.getByRole("option", { name: "2. Shape" }));
  expect(execute).toHaveBeenLastCalledWith("layer.setParent", { layers: [7], parent: 8 });
  await user.click(screen.getByRole("button", { name: "Schalter / Füllmethode", pressed: false }));
  await user.click(screen.getByRole("combobox", { name: "Title Füllmethode" }));
  await user.click(screen.getByRole("option", { name: "Multiplizieren" }));
  expect(execute).toHaveBeenLastCalledWith("layer.setBlendMode", { layers: [7], mode: "Multiply" });
});

it("filters layers and hides shy rows without changing the layer stack", async () => {
  const { user, execute } = setup();
  await user.click(screen.getByRole("button", { name: "Schüchterne Ebenen ausblenden" }));
  expect(screen.queryByRole("button", { name: "Shape" })).toBeNull();
  expect(screen.getByText("2 von 3 Ebenen")).toBeTruthy();
  await user.type(screen.getByRole("searchbox", { name: "Ebenen suchen" }), "missing");
  expect(screen.getByText("Keine passenden Ebenen.")).toBeTruthy();
  expect(screen.getByText("0 von 3 Ebenen")).toBeTruthy();
  expect(execute).not.toHaveBeenCalled();
});

it("finds layer name fragments across spelling and word order while preserving the stack", async () => {
  const { user, execute } = setup({ comp: { ...comp, layers: [
    { ...comp.layers[0], name: "Straße · Überblick" },
    { ...comp.layers[1], name: "Überblick Straße – Detail" },
    { ...comp.layers[2], name: "Überblick" },
  ] } });
  const field = screen.getByRole("searchbox", { name: "Ebenen suchen" });
  fireEvent.change(field, { target: { value: " uber  STRASSE " } });
  expect(screen.getByText("2 von 3 Ebenen")).toBeTruthy();
  const first = screen.getByRole("button", { name: "Straße · Überblick" });
  const second = screen.getByRole("button", { name: "Überblick Straße – Detail" });
  expect(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Überblick" })).toBeNull();
  await user.clear(field);
  expect(screen.getByText("3 Ebenen")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Überblick" })).toBeTruthy();
  expect(execute).not.toHaveBeenCalled();
});

it("browses matching layer names without selecting them and returns to the filter with Escape", async () => {
  const { user, execute } = setup({ comp: { ...comp, layers: [
    { ...comp.layers[0], name: "Titel oben" },
    comp.layers[1],
    { ...comp.layers[2], name: "Titel unten" },
  ] } });
  const search = screen.getByRole("searchbox", { name: "Ebenen suchen" });
  const first = screen.getByRole("button", { name: "Titel oben" });
  const last = screen.getByRole("button", { name: "Titel unten" });
  await user.click(screen.getByRole("button", { name: "Titel oben Eigenschaften" }));
  await user.type(search, "titel{ArrowUp}");
  expect(document.activeElement).toBe(last);
  await user.keyboard("{ArrowUp}");
  expect(document.activeElement).toBe(first);
  await user.keyboard("{ArrowUp}{End}");
  expect(document.activeElement).toBe(last);
  await user.keyboard("{Home}");
  expect(document.activeElement).toBe(first);
  await user.keyboard("{ArrowDown}{ArrowDown}");
  expect(document.activeElement).toBe(last);
  expect(execute).not.toHaveBeenCalled();
  await user.keyboard("{Enter}");
  expect(execute).toHaveBeenCalledExactlyOnceWith("layer.select", { layers: [9] });
  expect(document.activeElement).toBe(search);
  expect(search).toHaveProperty("value", "titel");
  await user.keyboard("{ArrowUp}{Escape}");
  expect(document.activeElement).toBe(search);
  expect(search).toHaveProperty("value", "titel");
  await user.keyboard("{ArrowDown}");
  expect(document.activeElement).toBe(first);
  await user.keyboard(" ");
  expect(execute).toHaveBeenLastCalledWith("layer.select", { layers: [7] });
  expect(document.activeElement).toBe(search);
});

it("reserves result navigation for unmodified keys after entry through the search field", async () => {
  const { user } = setup();
  const search = screen.getByRole("searchbox", { name: "Ebenen suchen" });
  const first = screen.getByRole("button", { name: "Title" });
  await user.click(search);
  for (const key of ["Home", "End", "ArrowRight", "Enter"]) {
    expect(fireEvent.keyDown(search, { key })).toBe(true);
  }
  for (const modifier of ["ctrlKey", "metaKey", "shiftKey", "altKey", "isComposing"]) {
    expect(fireEvent.keyDown(search, { key: "ArrowDown", [modifier]: true })).toBe(true);
  }
  await user.keyboard("{ArrowDown}");
  expect(document.activeElement).toBe(first);
  await user.click(first);
  expect(fireEvent.keyDown(first, { key: "End" })).toBe(true);
  expect(document.activeElement).toBe(first);
  await user.click(search);
  await user.keyboard("{ArrowDown}{Tab}");
  expect(document.activeElement).not.toBe(first);
  await user.keyboard("{Shift>}{Tab}{/Shift}");
  expect(document.activeElement).toBe(first);
  expect(fireEvent.keyDown(first, { key: "ArrowDown" })).toBe(true);
  await user.type(search, "kein Treffer");
  expect(fireEvent.keyDown(search, { key: "ArrowUp" })).toBe(true);
  expect(document.activeElement).toBe(search);
});

it("keeps focus in search while the layer buttons are disabled", async () => {
  const { user, execute } = setup({ busy: true });
  const search = screen.getByRole("searchbox", { name: "Ebenen suchen" });
  await user.click(search);
  expect(fireEvent.keyDown(search, { key: "ArrowDown" })).toBe(true);
  expect(document.activeElement).toBe(search);
  expect(execute).not.toHaveBeenCalled();
});

it("leaves keyboard editing to expanded properties and parent menus after browsing", async () => {
  const { user, execute } = setup();
  const search = screen.getByRole("searchbox", { name: "Ebenen suchen" });
  await user.click(screen.getByRole("button", { name: "Title Eigenschaften" }));
  await user.click(search);
  await user.keyboard("{ArrowDown}");
  const property = screen.getByRole("spinbutton", { name: "Opacity" });
  await user.click(property);
  fireEvent.change(property, { target: { value: "65" } });
  await user.keyboard("{Escape}");
  expect(document.activeElement).toBe(property);
  expect(property).toHaveProperty("value", "80");
  const parent = screen.getByRole("combobox", { name: "Title übergeordnete Ebene" });
  await user.click(parent);
  await user.keyboard("{ArrowDown}{Escape}");
  expect(screen.queryByRole("listbox")).toBeNull();
  expect(document.activeElement).toBe(parent);
  expect(execute).not.toHaveBeenCalled();
});

it("expands editable properties and locates stretched keyframes in composition time", async () => {
  const { user, execute } = setup();
  await user.click(screen.getByRole("button", { name: "Title Eigenschaften" }));
  const field = screen.getByRole("spinbutton", { name: "Opacity" });
  fireEvent.change(field, { target: { value: "50" } });
  fireEvent.submit(field.closest("form") ?? field);
  expect(execute).toHaveBeenLastCalledWith("prop.set", { comp: 1, layer: 7, path: "transform/opacity", time: 1, timeBase: "comp", value: 50 });
  await user.click(screen.getByRole("button", { name: "Opacity Keyframe bei 2.000 Sekunden" }));
  expect(execute).toHaveBeenLastCalledWith("engine.batch", { label: "Select Keyframe", steps: [
    { command: "keys.select", params: { comp: 1, keys: [{ layer: 7, prop: "transform/opacity", time: .5 }], timeBase: "layer", selectProperties: true } },
    { command: "time.set", params: { comp: 1, time: 2 } },
  ] });
});

it("previews scrubbing and commits pointer and keyboard navigation once", () => {
  const { execute } = setup();
  const slider = screen.getByRole("slider", { name: "Zeitposition" });
  fireEvent.change(slider, { target: { value: "75" } });
  expect(slider.getAttribute("aria-valuetext")).toBe("00:00:02:15");
  expect(execute).not.toHaveBeenCalled();
  fireEvent.pointerUp(slider);
  expect(execute).toHaveBeenCalledExactlyOnceWith("time.set", { time: 2.5 });
  fireEvent.change(slider, { target: { value: "90" } });
  fireEvent.keyUp(slider, { key: "ArrowRight" });
  expect(execute).toHaveBeenLastCalledWith("time.set", { time: 3 });
});

it("allows keyboard clip moves and clamps trim handles to a valid frame", () => {
  const { execute } = setup();
  fireEvent.keyDown(screen.getByRole("button", { name: "Title verschieben" }), { key: "ArrowRight" });
  expect(execute).toHaveBeenLastCalledWith("layer.timing", { layers: [7], delta: 1 / 30 });
  fireEvent.keyDown(screen.getByRole("slider", { name: "Title Anfang" }), { key: "ArrowLeft" });
  expect(execute).toHaveBeenLastCalledWith("layer.timing", { layers: [7], in: 0 });
});

it("keeps locked layer trims inert and exposes zoom limits", () => {
  const first = comp.layers[0];
  const { execute } = setup({ comp: { ...comp, layers: [{ ...first, switches: { locked: true } }] } });
  expect(screen.getByRole("button", { name: "Title verschieben" }).hasAttribute("disabled")).toBe(true);
  fireEvent.keyDown(screen.getByRole("slider", { name: "Title Ende" }), { key: "ArrowLeft" });
  expect(execute).not.toHaveBeenCalled();
  expect(screen.getByRole("button", { name: "Timeline verkleinern" }).hasAttribute("disabled")).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Timeline vergrößern" }));
  expect(screen.getByRole("slider", { name: "Timeline-Zoom" }).getAttribute("value")).toBe("2");
});

it("adds a property keyframe at the current composition time", async () => {
  const { user, execute } = setup();
  await user.click(screen.getByRole("button", { name: "Title Eigenschaften" }));
  await user.click(screen.getByRole("button", { name: "Opacity Keyframe setzen" }));
  await waitFor(() => expect(execute).toHaveBeenCalledWith("prop.addKey", { comp: 1, layer: 7, path: "transform/opacity", time: 1, timeBase: "comp", value: 80 }));
});

it("commits vector properties with Enter as well as when leaving the field", async () => {
  const vectorTree: PropertyGroup = { uid: 1, path: "", name: "Layer", children: [
    { uid: 2, path: "transform", name: "Transform", children: [
      { uid: 4, path: "transform/position", name: "Position", type: "vec3", value: [960, 540, 0], keys: [] },
    ] },
  ] };
  const { user, execute } = setup({ propertyTree: vectorTree });
  await user.click(screen.getByRole("button", { name: "Title Eigenschaften" }));
  const x = screen.getByRole("spinbutton", { name: "Position X" });
  await user.clear(x);
  await user.type(x, "1000{Enter}");
  expect(execute).toHaveBeenCalledWith("prop.set", { comp: 1, layer: 7, path: "transform/position", time: 1, timeBase: "comp", value: [1000, 540, 0] });
});

it("reveals filtered properties for selected layers and still allows collapsing them", async () => {
  const { user } = setup({ propertyFilter: "opacity" });
  expect(screen.getByRole("spinbutton", { name: "Opacity" })).toBeTruthy();
  const disclosure = screen.getByRole("button", { name: "Title Eigenschaften" });
  expect(disclosure.getAttribute("aria-expanded")).toBe("true");
  await user.click(disclosure);
  expect(screen.queryByRole("spinbutton", { name: "Opacity" })).toBeNull();
});

it("cuts at the clicked frame in cut mode without selecting, dragging or showing trim handles", () => {
  const onCut = vi.fn();
  setup({ cutMode: true, onCut });
  const bar = screen.getByRole("button", { name: "Title schneiden" });
  const cell = bar.closest(".layer-time-cell");
  if (!cell) throw new Error("Missing timeline cell");
  vi.spyOn(cell, "getBoundingClientRect").mockReturnValue(new DOMRect(200, 0, 1000, 30));
  fireEvent.click(bar, { clientX: 600, detail: 1 });
  fireEvent.click(bar, { clientX: 800, detail: 1 });
  expect(onCut.mock.calls).toEqual([[7, 2], [7, 3]]);
  expect(screen.queryByRole("slider", { name: "Title Anfang" })).toBeNull();
});

it("offers one visible switch-mode action", () => {
  setup();
  expect(screen.getAllByRole("button", { name: "Schalter / Füllmethode" })).toHaveLength(1);
});

it("offers three ways to start in an empty composition", async () => {
  const onTemplates = vi.fn();
  const { user, execute } = setup({ comp: { ...comp, layers: [] }, onTemplates });
  await user.click(screen.getByRole("button", { name: "Medien wählen …" }));
  expect(execute).toHaveBeenCalledExactlyOnceWith("file.import");
  await user.click(screen.getByRole("button", { name: "Vorlage wählen …" }));
  expect(onTemplates).toHaveBeenCalledOnce();
  await user.click(screen.getByRole("button", { name: "Führung starten" }));
  expect(useGuideStore.getState().request?.id).toBe("add-text");
  await user.type(screen.getByRole("searchbox", { name: "Ebenen suchen" }), "x");
  expect(screen.queryByRole("button", { name: "Führung starten" })).toBeNull();
});

it("explains when existing layers are hidden by the shy filter", async () => {
  const { user } = setup({ comp: { ...comp, layers: comp.layers.map((layer) => ({ ...layer, switches: { shy: true } })) } });
  await user.click(screen.getByRole("button", { name: "Schüchterne Ebenen ausblenden" }));
  expect(screen.getByText("Schüchterne Ebenen sind ausgeblendet.")).toBeTruthy();
  expect(screen.queryByText("Noch keine Ebenen.")).toBeNull();
});

it("does not offer descendants as a parent and still allows clearing an existing parent", async () => {
  const { user, execute } = setup({ comp: { ...comp, layers: comp.layers.map((layer) => ({ ...layer, parent: layer.id === 7 ? 8 : layer.id === 9 ? 7 : null })) } });
  expect(screen.getByRole("combobox", { name: "Title übergeordnete Ebene" }).textContent).toBe("2. Shape");
  await user.click(screen.getByRole("combobox", { name: "Shape übergeordnete Ebene" }));
  expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual(["Keine"]);
  await user.keyboard("{Escape}");
  await user.click(screen.getByRole("combobox", { name: "Title übergeordnete Ebene" }));
  expect(screen.queryByRole("option", { name: "3. Background" })).toBeNull();
  await user.click(screen.getByRole("option", { name: "Keine" }));
  expect(execute).toHaveBeenCalledExactlyOnceWith("layer.setParent", { layers: [7], parent: null });
});


it.each([{ shiftKey: true }, { metaKey: true }, { ctrlKey: true }])("extends or toggles a keyframe selection using modifiers %j", (modifiers) => {
  const { execute } = setup({ propertyFilter: "animated" });
  fireEvent.click(screen.getByRole("button", { name: "Opacity Keyframe bei 2.000 Sekunden" }), modifiers);
  expect(execute).toHaveBeenLastCalledWith("engine.batch", expect.objectContaining({ steps: [
    { command: "keys.select", params: { comp: 1, keys: [{ layer: 7, prop: "transform/opacity", time: .5 }], timeBase: "layer", toggle: true, selectProperties: true } },
    { command: "time.set", params: { comp: 1, time: 2 } },
  ] }));
});

it("exposes the actual engine key selection instead of marking every key identically", () => {
  setup({ propertyFilter: "animated", selectedKeys: [{ layer: 7, prop: 3, time: .5 }] });
  expect(screen.getByRole("button", { name: "Opacity Keyframe bei 2.000 Sekunden" }).getAttribute("aria-pressed")).toBe("true");
});

it("disables audio for a silent image while enabling nested composition audio", () => {
  const media = { ...comp, layers: [
    { ...comp.layers[0], id: 11, type: "Footage", name: "Still.png", hasAudio: false, switches: { audio: true } },
    { ...comp.layers[0], id: 12, type: "Composition", name: "Nested", hasAudio: true, switches: { audio: true } },
    { ...comp.layers[0], id: 13, type: "Footage", name: "Audio.wav", hasAudio: true, audioOnly: true, switches: { audio: true } },
  ] };
  const { execute } = setup({ comp: media, selectedLayers: [13] });
  const still = screen.getByRole("button", { name: "Audio: Still.png" });
  expect(still.hasAttribute("disabled")).toBe(true);
  expect(still.getAttribute("aria-pressed")).toBe("false");
  fireEvent.click(still); expect(execute).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Audio: Nested" }));
  expect(execute).toHaveBeenLastCalledWith("layer.setSwitch", { layers: [12], switch: "audio", value: false });
  fireEvent.click(screen.getByRole("button", { name: "Audio: Audio.wav" }));
  expect(execute).toHaveBeenLastCalledWith("layer.setSwitch", { layers: [13], switch: "audio", value: false });
});


it("keeps the last fractional-duration frame reachable and displays its actual time", () => {
  const { execute } = setup({ comp: { ...comp, duration: 5.01 }, time: 5 });
  const slider = screen.getByRole("slider", { name: "Zeitposition" });
  expect(slider.getAttribute("max")).toBe("150");
  expect(slider.getAttribute("value")).toBe("150");
  expect(slider.getAttribute("aria-valuetext")).toBe("00:00:05:00");
  fireEvent.change(slider, { target: { value: "120" } });
  fireEvent.change(slider, { target: { value: "150" } });
  fireEvent.keyUp(slider, { key: "End" });
  expect(execute).toHaveBeenLastCalledWith("time.set", { time: 5 });
});

it("mounts only the layers near the viewport and still reaches every layer by keyboard", async ({ onTestFinished }) => {
  const viewportHeight = vi.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(260);
  const rowHeight = vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(26);
  onTestFinished(() => { viewportHeight.mockRestore(); rowHeight.mockRestore(); });
  const layers = Array.from({ length: 200 }, (_, index) => ({ id: index + 1, name: `Ebene ${index + 1}`, type: "Solid", in: 0, out: 5, start: 0, stretch: 100 }));
  const { container, user, execute } = setup({ comp: { ...comp, layers }, selectedLayers: [], propertyTree: undefined });
  expect(screen.getByRole("button", { name: "Ebene 1" })).toBeTruthy();
  expect(container.querySelectorAll(".layer-timeline-row").length).toBeLessThan(40);
  expect(screen.queryByRole("button", { name: "Ebene 200" })).toBeNull();
  expect(screen.getByText("200 Ebenen")).toBeTruthy();
  const rows = container.querySelectorAll(".layer-timeline-row").length;
  await waitFor(() => expect(screen.getAllByRole("button", { name: /^Sichtbarkeit: / })).toHaveLength(rows), { timeout: SLOW_MACHINE_MS });
  await user.click(screen.getByRole("searchbox", { name: "Ebenen suchen" }));
  await user.keyboard("{ArrowUp}");
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Ebene 200" }));
  await user.keyboard("{Home}");
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Ebene 1" }));
  await user.keyboard("{Enter}");
  expect(execute).toHaveBeenCalledExactlyOnceWith("layer.select", { layers: [1] });
});

it("keeps the groups of an opened layer as they were while the list scrolls away", async ({ onTestFinished }) => {
  const viewportHeight = vi.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(260);
  const rowHeight = vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(26);
  onTestFinished(() => { viewportHeight.mockRestore(); rowHeight.mockRestore(); });
  const layers = Array.from({ length: 200 }, (_, index) => ({ id: index + 1, name: `Ebene ${index + 1}`, type: "Solid", in: 0, out: 5, start: 0, stretch: 100 }));
  const { container, user } = setup({ comp: { ...comp, layers }, selectedLayers: [1] });
  await user.click(screen.getByRole("button", { name: "Ebene 1 Eigenschaften" }));
  await user.click(screen.getByRole("button", { name: "Transform" }));
  await user.click(screen.getByRole("searchbox", { name: "Ebenen suchen" }));
  await user.keyboard("{ArrowUp}");
  const area = container.querySelector(".layer-timeline-scroll");
  if (!area) throw new Error("Missing scroll area");
  area.scrollTop = 3_000;
  fireEvent.scroll(area);
  await waitFor(() => expect(screen.queryByRole("button", { name: "Ebene 3" })).toBeNull());
  expect(screen.getByRole("button", { name: "Transform" }).getAttribute("aria-expanded")).toBe("false");
});

it("keeps the layer a guide points at mounted in a long list", ({ onTestFinished }) => {
  const viewportHeight = vi.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(260);
  const rowHeight = vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(26);
  const layers = Array.from({ length: 200 }, (_, index) => ({ id: index + 1, name: `Ebene ${index + 1}`, type: "Solid", in: 0, out: 5, start: 0, stretch: 100 }));
  useGuideStore.setState({ world: { epoch: 0, comp: { ...comp, layers }, comps: [1], time: 0, selected: [], tree: null, playing: false, exporting: false, opened: null } });
  onTestFinished(() => { viewportHeight.mockRestore(); rowHeight.mockRestore(); useGuideStore.setState({ run: null, request: null, world: null }); });
  const { container } = setup({ comp: { ...comp, layers }, selectedLayers: [], propertyTree: undefined });
  expect(screen.queryByRole("button", { name: "Ebene 150" })).toBeNull();
  act(() => {
    useGuideStore.getState().start({ title: "Test", layer: "Ebene 150", steps: [{ text: "Ebene wählen", anchor: "timeline.layer", done: { kind: "select" } }] }, "guide");
    const { world, observe } = useGuideStore.getState();
    if (world) observe(world);
  });
  expect(screen.getByRole("button", { name: "Ebene 150" })).toBeTruthy();
  expect(container.querySelectorAll(".layer-timeline-row").length).toBeLessThan(40);
});
