import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, expect, it, vi } from "vitest";
import { EffectsPanel } from "./EffectsPanel";
import { focusEffectLibrary } from "./lib/library-focus-event";
import { engineCall } from "../lib/engine";
import type { PropertyContext } from "../inspector/types/properties";
import type { EffectsPanelProps, LibraryStage } from "./types/effects-panel";
import { motionPreset } from "./test/motion-preset";

vi.mock("../lib/engine", () => ({ engineCall: vi.fn() }));

const context: PropertyContext = { comp: 1, layer: 2, time: 0, frameRate: 30, duration: 5, start: 0, stretch: 100, busy: false, execute: async () => true };
const stage: LibraryStage = { projectGeneration: 3, comp: 1, width: 1920, height: 1080, busy: false, layers: [{ id: 2, name: "Titel", type: "Text" }, { id: 3, name: "Bild", type: "Footage" }], selected: [2], viewer: [], execute: async () => true };
const presets = [
  motionPreset({ id: "popIn", name: "Pop", category: "Einblenden", description: "Springt auf.", keywords: ["scale", "bounce"] }),
  motionPreset({ id: "slideIn", name: "Slide mit Schwung", category: "Einblenden", directions: ["left", "right"], keywords: ["rutschen"] }),
  motionPreset({ id: "typewriter", name: "Schreibmaschine", category: "Text", applies: "text", unit: "character", stagger: 1, keywords: ["typewriter"] }),
  motionPreset({ id: "kenBurnsIn", name: "Ken Burns rein", category: "Kamera", mode: "span", applies: "picture", duration: null }),
  motionPreset({ id: "bgSlowFog", name: "Nebel", category: "Hintergrund", mode: "look", applies: "comp", duration: null, ease: null, eases: [], strength: false }),
  motionPreset({ id: "lookGlow", name: "Glow", category: "Licht", mode: "look", duration: null, ease: null, eases: [], keywords: ["leuchten"] }),
];

function renderLibrary(props: Partial<EffectsPanelProps> = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(["engine", "effectValues"], [], { updatedAt: Date.now() + 60_000 });
  client.setQueryData(["engine", "effects"], [
    { id: "ec.blur.gaussian", name: "Gaussian Blur", category: "Blur & Sharpen" },
    { id: "ec.color.tint", name: "Tint", category: "Color Correction" },
  ]);
  client.setQueryData(["engine", "motionPresets"], presets);
  return { client, ...render(<QueryClientProvider client={client}><EffectsPanel context={context} {...props} /></QueryClientProvider>) };
}
const showEffects = () => fireEvent.click(screen.getByRole("button", { name: "Effekte" }));
const search = () => screen.getByRole("textbox", { name: "Effekte und Animationen suchen" });
const openOptions = () => fireEvent.click(screen.getByRole("button", { name: "Anpassen" }));
const panel = (client: QueryClient, props: Partial<EffectsPanelProps>) => <QueryClientProvider client={client}><EffectsPanel context={context} {...props} /></QueryClientProvider>;

beforeEach(() => { localStorage.clear(); vi.mocked(engineCall).mockReset(); });

it("loads only the requested catalog when a shortcut opens the hidden library", async () => {
  const engine = vi.mocked(engineCall);
  engine.mockResolvedValue([{ id: "ec.color.tint", name: "Tint", category: "Color Correction" }]);
  const client = new QueryClient();
  const { rerender } = render(panel(client, { context: null, active: false }));
  act(() => { focusEffectLibrary("effect"); });
  expect(engine).not.toHaveBeenCalled();
  engine.mockImplementation(async (command) => command === "effect.list" ? [{ id: "ec.color.tint", name: "Tint", category: "Color Correction" }] : []);
  rerender(panel(client, { context: null }));
  expect(await screen.findByRole("button", { name: "Einfärben" })).toBeTruthy();
  expect(engine.mock.calls.map(([command]) => command).sort()).toEqual(["anim.effectPresets", "effect.list"]);
  expect(screen.getByRole("button", { name: "Effekte" }).getAttribute("aria-pressed")).toBe("true");
});

it("refreshes saved effects on return while preserving the library search", async () => {
  const user = userEvent.setup();
  const engine = vi.mocked(engineCall);
  let saved: { path: string; name: string }[] = [];
  engine.mockImplementation(async command => command === "anim.effectPresets" ? saved : []);
  const client = new QueryClient();
  const { rerender } = render(panel(client, { context: null }));
  showEffects();
  await screen.findByText("Nichts Passendes gefunden.");
  await user.type(search(), "Licht");
  rerender(panel(client, { context: null, active: false }));
  engine.mockClear();
  saved = [{ path: "/saved/licht.ecpreset", name: "Weiches Licht" }];
  await act(async () => { await client.invalidateQueries({ queryKey: ["engine", "effectValues"] }); });
  expect(engine).not.toHaveBeenCalled();
  rerender(panel(client, { context: null }));
  expect(await screen.findByRole("button", { name: "Weiches Licht" })).toBeTruthy();
  expect(search()).toHaveProperty("value", "Licht");
  expect(engine.mock.calls.map(([command]) => command)).toEqual(["anim.effectPresets"]);
});

it("finds effects by their German and English names and applies them to the explicit layer", async () => {
  const user = userEvent.setup();
  const execute = vi.fn().mockResolvedValue(true);
  const onShowProperties = vi.fn();
  renderLibrary({ context: { ...context, execute }, stage: { ...stage, execute, highestUid: () => 41 }, onShowProperties });
  showEffects();
  await user.type(search(), "gaussian blur");
  expect(screen.queryByRole("button", { name: "Einfärben" })).toBeNull();
  await user.clear(search());
  await user.type(search(), "gaußsche");
  await user.click(screen.getByRole("button", { name: "Gaußsche Unschärfe" }));
  expect(execute).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "Anwenden" }));
  expect(execute).toHaveBeenCalledExactlyOnceWith("effect.apply", { comp: 1, layers: [2], effect: "ec.blur.gaussian" });
  expect(await screen.findByRole("status")).toHaveProperty("textContent", expect.stringContaining("Gaußsche Unschärfe hinzugefügt"));
  await user.click(screen.getByRole("button", { name: "Parameter bearbeiten" }));
  expect(onShowProperties).toHaveBeenCalledExactlyOnceWith(41);
  await user.type(search(), "not-found");
  expect(screen.getByText("Nichts Passendes gefunden.")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Anwenden" })).toBeNull();
});

it("filters categories and resets filters from the empty state", async () => {
  const user = userEvent.setup();
  renderLibrary();
  showEffects();
  await user.click(screen.getByRole("combobox", { name: "Kategorie" }));
  await user.click(screen.getByRole("option", { name: "Farbe" }));
  expect(screen.queryByRole("button", { name: "Gaußsche Unschärfe" })).toBeNull();
  await user.click(screen.getByRole("button", { name: "Favoriten" }));
  expect(screen.getByText("Noch keine passenden Favoriten.")).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Alle anzeigen" }));
  expect(screen.getByRole("button", { name: "Gaußsche Unschärfe" })).toBeTruthy();
});

it("groups animations by category, keeps looks apart and searches in both languages", async () => {
  const user = userEvent.setup();
  renderLibrary();
  expect([...document.querySelectorAll(".effect-library-group")].map((group) => group.textContent)).toEqual(["Einblenden", "Text", "Kamera"]);
  expect(screen.queryByRole("button", { name: "Glow" })).toBeNull();
  for (const [query, name] of [["bounce", "Pop"], ["rutschen", "Slide mit Schwung"], ["typewriter", "Schreibmaschine"]]) {
    await user.clear(search());
    await user.type(search(), query);
    expect(screen.getByRole("button", { name })).toBeTruthy();
    expect(document.querySelectorAll(".effect-library-card")).toHaveLength(1);
  }
  await user.clear(search());
  await user.click(screen.getByRole("button", { name: "Looks" }));
  expect(screen.getByRole("button", { name: "Glow" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Pop" })).toBeNull();
});

it("remembers favorites across remounts without applying them", async () => {
  const user = userEvent.setup();
  const execute = vi.fn();
  const first = renderLibrary({ context: { ...context, execute } });
  await user.click(screen.getByRole("button", { name: "Pop merken" }));
  first.unmount();
  renderLibrary({ context: { ...context, execute } });
  await user.click(screen.getByRole("button", { name: "Favoriten" }));
  expect(screen.getByRole("button", { name: "Pop" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Schreibmaschine" })).toBeNull();
  expect(execute).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "Pop aus Favoriten entfernen" }));
  expect(screen.getByText("Noch keine passenden Favoriten.")).toBeTruthy();
});

it("applies by double-click and records only successful applications in recency order", async () => {
  const user = userEvent.setup();
  const execute = vi.fn().mockResolvedValueOnce(true).mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  renderLibrary({ context: { ...context, execute } });
  showEffects();
  await user.dblClick(screen.getByRole("button", { name: "Einfärben" }));
  await user.dblClick(screen.getByRole("button", { name: "Gaußsche Unschärfe" }));
  expect(execute).toHaveBeenCalledTimes(2);
  expect(await screen.findByRole("alert")).toHaveProperty("textContent", "Gaußsche Unschärfe konnte nicht angewendet werden.");
  await user.click(screen.getByRole("button", { name: "Zuletzt" }));
  expect(screen.queryByRole("button", { name: "Gaußsche Unschärfe" })).toBeNull();
  await user.click(screen.getByRole("button", { name: "Alle" }));
  await user.dblClick(screen.getByRole("button", { name: "Gaußsche Unschärfe" }));
  await user.click(screen.getByRole("button", { name: "Zuletzt" }));
  expect([...document.querySelectorAll(".effect-library-entry")].map((entry) => entry.getAttribute("aria-label"))).toEqual(["Gaußsche Unschärfe", "Einfärben"]);
});

it("offers transitions only while a composition is open and falls back to animations", () => {
  const timeline = { execute: vi.fn(), busy: false, frameRate: 30, selectedCount: 1 };
  const view = renderLibrary({ stage, timeline });
  fireEvent.click(screen.getByRole("button", { name: "Übergänge" }));
  expect(screen.getByRole("list", { name: "Übergänge" })).toBeTruthy();
  expect(screen.queryByRole("list", { name: "Ergebnisse" })).toBeNull();
  view.rerender(panel(view.client, { stage }));
  expect(screen.queryByRole("button", { name: "Übergänge" })).toBeNull();
  expect(screen.getByRole("button", { name: "Pop" })).toBeTruthy();
});

it("starts every section and filter at the top of the list", () => {
  renderLibrary({ stage });
  const scroller = screen.getByRole("list", { name: "Ergebnisse" }).parentElement!;
  scroller.scrollTop = 200;
  showEffects();
  expect(scroller.scrollTop).toBe(0);
  scroller.scrollTop = 200;
  fireEvent.change(search(), { target: { value: "ein" } });
  expect(scroller.scrollTop).toBe(0);
});

it("applies an animation with one click, offers to watch it and tunes the applied one", async () => {
  const execute = vi.fn().mockResolvedValue(true);
  const onPreview = vi.fn();
  vi.mocked(engineCall).mockResolvedValue({ preset: "slideIn", layers: [2], notes: ["Hinweis der Engine."], start: 1.5 });
  renderLibrary({ context: { ...context, layerName: "Titel", execute }, stage, onPreview });
  fireEvent.click(screen.getByRole("button", { name: "Slide mit Schwung" }));
  expect(execute).toHaveBeenCalledExactlyOnceWith("motion.apply", { comp: 1, layers: [2], preset: "slideIn", duration: 0.5, direction: "left", ease: "soft", at: "start", replace: "similar" });
  expect(await screen.findByText(/Hinweis der Engine/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Ansehen" }));
  expect(onPreview).toHaveBeenCalledExactlyOnceWith(1.5);
  openOptions();
  fireEvent.click(screen.getByRole("button", { name: "Von rechts" }));
  await waitFor(() => expect(execute).toHaveBeenLastCalledWith("motion.apply", expect.objectContaining({ direction: "right", replace: true })));
  fireEvent.change(screen.getByRole("slider", { name: "Dauer" }), { target: { value: "1.2" } });
  await waitFor(() => expect(execute).toHaveBeenLastCalledWith("motion.apply", expect.objectContaining({ duration: 1.2, direction: "right", replace: true })));
  fireEvent.click(screen.getByRole("button", { name: "Noch einmal" }));
  expect(execute.mock.lastCall?.[1]).not.toHaveProperty("replace");
});

it("moves the preview along when tuning shifts the start and keeps working during playback", async () => {
  const execute = vi.fn().mockResolvedValue(true);
  const onPreview = vi.fn();
  vi.mocked(engineCall).mockResolvedValueOnce({ preset: "popIn", layers: [2], notes: [], start: 0 })
    .mockResolvedValueOnce({ preset: "popIn", layers: [2], notes: [], start: 0 })
    .mockResolvedValue({ preset: "popIn", layers: [2], notes: [], start: 9.5 });
  renderLibrary({ context: { ...context, busy: true, execute }, stage, onPreview });
  fireEvent.click(screen.getByRole("button", { name: "Pop" }));
  await screen.findByRole("status");
  openOptions();
  fireEvent.change(screen.getByRole("slider", { name: "Dauer" }), { target: { value: "0.8" } });
  await waitFor(() => { fireEvent.click(screen.getByRole("button", { name: "Ansehen" })); expect(onPreview).toHaveBeenLastCalledWith(9.5); });
});

it("only remembers options while nothing was applied and uses them for the next click", () => {
  const execute = vi.fn().mockResolvedValue(true);
  const view = renderLibrary({ context: null, stage: { ...stage, selected: [] } });
  fireEvent.click(screen.getByRole("button", { name: "Pop" }));
  openOptions();
  fireEvent.change(screen.getByRole("slider", { name: "Stärke" }), { target: { value: "1.5" } });
  expect(screen.getByText("Wähle eine Ebene zum Anwenden.")).toBeTruthy();
  view.rerender(panel(view.client, { context: { ...context, execute }, stage }));
  expect(execute).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Anwenden" }));
  expect(execute).toHaveBeenCalledExactlyOnceWith("motion.apply", expect.objectContaining({ preset: "popIn", strength: 1.5 }));
});

it("explains why an animation does not fit and does not apply it", () => {
  const execute = vi.fn();
  renderLibrary({ context: { ...context, execute }, stage });
  fireEvent.click(screen.getByRole("button", { name: "Ken Burns rein" }));
  expect(screen.getByText("Nur für Bilder, Videos und Flächen.")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Anwenden" }).hasAttribute("disabled")).toBe(true);
  expect(execute).not.toHaveBeenCalled();
});

it("leaves a locked layer alone, also when double-clicking an effect", async () => {
  const user = userEvent.setup();
  const execute = vi.fn();
  renderLibrary({ context: { ...context, execute }, stage: { ...stage, layers: [{ ...stage.layers[0], switches: { locked: true } }] } });
  await user.click(screen.getByRole("button", { name: "Pop" }));
  expect(screen.getByText("Die Ebene ist gesperrt.")).toBeTruthy();
  showEffects();
  await user.dblClick(screen.getByRole("button", { name: "Einfärben" }));
  expect(execute).not.toHaveBeenCalled();
});

it("applies to every selected layer and offers a delay between them", () => {
  const execute = vi.fn().mockResolvedValue(true);
  renderLibrary({ context: { ...context, execute }, stage: { ...stage, selected: [2, 3] } });
  fireEvent.click(screen.getByRole("button", { name: "Pop" }));
  expect(execute).toHaveBeenCalledExactlyOnceWith("motion.apply", expect.objectContaining({ layers: [2, 3], layerOffset: 0.08 }));
  expect(screen.getByText("Ziel: 2 Ebenen")).toBeTruthy();
  openOptions();
  expect(screen.getByRole("slider", { name: "Je Ebene" })).toBeTruthy();
});

it("applies by dragging onto a timeline layer, spreads over the selection and cancels with Escape", async () => {
  const selectRow = vi.fn();
  const execute = vi.fn(async (command: string) => { if (command === "layer.select") act(selectRow); return true; });
  const view = renderLibrary({ context: null, stage: { ...stage, selected: [], execute } });
  selectRow.mockImplementation(() => { view.rerender(panel(view.client, { context: null, stage: { ...stage, selected: [3], execute } })); });
  const row = document.body.appendChild(document.createElement("div"));
  row.dataset.layerTarget = "3";
  document.elementFromPoint = () => row;
  const drag = () => {
    const card = screen.getByRole("button", { name: "Pop" });
    fireEvent.pointerDown(card, { button: 0, clientX: 0, clientY: 0 });
    fireEvent.pointerMove(window, { clientX: 40, clientY: 40 });
  };
  drag();
  expect(document.querySelector(".library-drag")?.textContent).toBe("PopBild");
  fireEvent.keyDown(window, { key: "Escape" });
  fireEvent.pointerUp(window);
  fireEvent.click(screen.getByRole("button", { name: "Pop" }));
  expect(document.querySelector(".library-drag")).toBeNull();
  expect(execute).not.toHaveBeenCalled();
  drag();
  fireEvent.pointerUp(window);
  await waitFor(() => expect(execute).toHaveBeenLastCalledWith("motion.apply", expect.objectContaining({ layers: [3], preset: "popIn" })));
  expect(execute.mock.calls[0]).toEqual(["layer.select", { comp: 1, layers: [3] }]);
  expect(await screen.findByText(/Pop hinzugefügt/)).toBeTruthy();
  view.rerender(panel(view.client, { context: { ...context, execute }, stage: { ...stage, selected: [2, 3], execute } }));
  await waitFor(() => expect(screen.getByRole("button", { name: "Anwenden" }).hasAttribute("disabled")).toBe(false));
  drag();
  expect(document.querySelector(".library-drag")?.textContent).toBe("Pop2 Ebenen");
  fireEvent.pointerUp(window);
  await waitFor(() => expect(execute).toHaveBeenLastCalledWith("motion.apply", expect.objectContaining({ layers: [2, 3] })));
  row.remove();
});

it("adds a background without any layer, by click and by dropping it on the canvas", async () => {
  const execute = vi.fn().mockResolvedValue(true);
  const onShowProperties = vi.fn();
  renderLibrary({ context: null, stage: { ...stage, selected: [], execute, highestUid: () => 41 }, onShowProperties });
  fireEvent.click(screen.getByRole("button", { name: "Looks" }));
  fireEvent.click(screen.getByRole("button", { name: "Nebel" }));
  expect(execute).toHaveBeenCalledExactlyOnceWith("motion.apply", { comp: 1, layers: [], preset: "bgSlowFog", replace: "similar" });
  expect(screen.getByText("Ziel: neue Ebene ganz hinten")).toBeTruthy();
  await screen.findByRole("status");
  fireEvent.click(screen.getByRole("button", { name: "Parameter bearbeiten" }));
  expect(onShowProperties).toHaveBeenCalledExactlyOnceWith(0);
  const canvas = document.body.appendChild(document.createElement("div"));
  canvas.className = "canvas-viewport";
  for (const [element, calls] of [[document.body, 1], [canvas, 2]] as const) {
    document.elementFromPoint = () => element;
    fireEvent.pointerDown(screen.getByRole("button", { name: "Nebel" }), { button: 0, clientX: 0, clientY: 0 });
    fireEvent.pointerMove(window, { clientX: 40, clientY: 40 });
    fireEvent.pointerUp(window);
    await waitFor(() => expect(execute).toHaveBeenCalledTimes(calls));
  }
  canvas.remove();
});

it("browses without a target layer and blocks application while busy", async () => {
  const user = userEvent.setup();
  const execute = vi.fn();
  const first = renderLibrary({ context: null });
  await user.click(screen.getByRole("button", { name: "Pop" }));
  expect(screen.getByRole("button", { name: "Anwenden" }).hasAttribute("disabled")).toBe(true);
  first.unmount();
  renderLibrary({ context: { ...context, busy: true, execute } });
  await user.dblClick(screen.getByRole("button", { name: "Pop" }));
  expect(execute).not.toHaveBeenCalled();
});

it("uses the current target and edit lock when double-clicking an already selected effect", async () => {
  const user = userEvent.setup();
  const previous = vi.fn().mockResolvedValue(true);
  const next = vi.fn().mockResolvedValue(true);
  const view = renderLibrary({ context: { ...context, execute: previous } });
  showEffects();
  const effect = screen.getByRole("button", { name: "Einfärben" });
  await user.click(effect);
  const switchTarget = (busy: boolean) => view.rerender(panel(view.client, { context: { ...context, layer: 3, busy, execute: next } }));
  switchTarget(true);
  await user.dblClick(effect);
  expect(next).not.toHaveBeenCalled();
  switchTarget(false);
  await user.dblClick(effect);
  expect(next).toHaveBeenCalledExactlyOnceWith("effect.apply", { comp: 1, layers: [3], effect: "ec.color.tint" });
  expect(previous).not.toHaveBeenCalled();
});

it("recovers from malformed stored preferences", async () => {
  localStorage.setItem("l8editor:effect-library", '{"favorites":42}');
  const user = userEvent.setup();
  renderLibrary();
  await user.click(screen.getByRole("button", { name: "Favoriten" }));
  expect(screen.getByText("Noch keine passenden Favoriten.")).toBeTruthy();
});

it("shows a registry error and retries loading", async () => {
  const user = userEvent.setup();
  let failed = false;
  vi.mocked(engineCall).mockImplementation(async () => {
    if (!failed) { failed = true; throw new Error("Bibliothek nicht erreichbar."); }
    return presets;
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(panel(client, {}));
  expect(await screen.findByRole("alert")).toHaveProperty("textContent", expect.stringContaining("Bibliothek nicht erreichbar."));
  await user.click(screen.getByRole("button", { name: "Erneut laden" }));
  expect(await screen.findByRole("button", { name: "Pop" })).toBeTruthy();
  expect(screen.queryByRole("alert")).toBeNull();
});

it("prevents duplicate application while a command is pending", async () => {
  const user = userEvent.setup();
  let complete: (value: boolean) => void = () => {};
  const execute = vi.fn(() => new Promise<boolean>((resolve) => { complete = resolve; }));
  renderLibrary({ context: { ...context, execute } });
  await user.dblClick(screen.getByRole("button", { name: "Pop" }));
  expect(screen.getByRole("button", { name: "Läuft …" }).hasAttribute("disabled")).toBe(true);
  expect(execute).toHaveBeenCalledOnce();
  complete(true);
  expect(await screen.findByRole("status")).toHaveProperty("textContent", expect.stringContaining("Pop hinzugefügt"));
});

it("keeps the searched preset when the selected layer changes and clears old feedback", async () => {
  const user = userEvent.setup();
  const execute = vi.fn().mockResolvedValue(true);
  const view = renderLibrary({ context: { ...context, execute } });
  await user.type(search(), "schwung");
  await user.click(screen.getByRole("button", { name: "Slide mit Schwung" }));
  expect(await screen.findByRole("status")).toBeTruthy();
  view.rerender(panel(view.client, { context: { ...context, layer: 3, execute } }));
  expect(search()).toHaveProperty("value", "schwung");
  expect(screen.queryByRole("status")).toBeNull();
  await user.click(screen.getByRole("button", { name: "Anwenden" }));
  expect(execute).toHaveBeenLastCalledWith("motion.apply", expect.objectContaining({ layers: [3], preset: "slideIn" }));
});

it("moves the selection through grouped results with arrow keys without applying", async () => {
  const user = userEvent.setup();
  const execute = vi.fn();
  renderLibrary({ context: { ...context, execute } });
  act(() => { search().focus(); });
  await user.keyboard("{ArrowUp}");
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Ken Burns rein" }));
  await user.keyboard("{Home}{ArrowDown}{ArrowDown}");
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Schreibmaschine" }));
  expect(screen.getByRole("button", { name: "Schreibmaschine" })).toHaveProperty("ariaPressed", "true");
  expect(execute).not.toHaveBeenCalled();
  await user.keyboard("{Escape}");
  expect(document.activeElement).toBe(search());
});

it("keeps text editing, composition, modified arrows and empty results in the search field", async () => {
  const user = userEvent.setup();
  renderLibrary();
  const input = search();
  await user.type(input, "pop");
  for (const key of ["Home", "End", "ArrowLeft", "Enter"]) {
    expect(fireEvent.keyDown(input, { key })).toBe(true);
  }
  for (const modifier of ["ctrlKey", "metaKey", "shiftKey", "altKey", "isComposing"]) {
    expect(fireEvent.keyDown(input, { key: "ArrowDown", [modifier]: true })).toBe(true);
  }
  expect(document.activeElement).toBe(input);
  await user.type(input, "xyz");
  expect(fireEvent.keyDown(input, { key: "ArrowDown" })).toBe(true);
  expect(document.activeElement).toBe(input);
});

it("shows local named values in the existing library and requires an explicit target; broken files stay readable", async () => {
  const user = userEvent.setup();
  const execute = vi.fn().mockResolvedValue(true);
  vi.mocked(engineCall).mockResolvedValue({ comp: 1, layer: 2, effect: null, name: null, revision: 8 });
  const { client } = renderLibrary({ context: { ...context, layerName: "Hero", execute } });
  act(() => { client.setQueryData(["engine", "effectValues"], [{ path: "/tmp/Soft.ecpreset", name: "Soft" }, { path: "/tmp/Broken.ecpreset", name: "Broken", error: "Datei fehlt" }], { updatedAt: Date.now() + 60_000 }); });
  showEffects();
  await user.click(await screen.findByRole("button", { name: "Soft" }));
  expect(screen.getByText("Ziel: Hero")).toBeTruthy();
  expect(execute).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "Startwerte hinzufügen" }));
  expect(execute).toHaveBeenCalledExactlyOnceWith("anim.applyPreset", { comp: 1, layers: [2], path: "/tmp/Soft.ecpreset", effectValuesOnly: true, expectedRevision: 8 });
  await user.click(await screen.findByRole("button", { name: "Broken" }));
  expect(screen.getByRole("alert").textContent).toBe("Datei fehlt");
  expect(screen.getByRole("button", { name: "Startwerte hinzufügen" }).hasAttribute("disabled")).toBe(true);
});
