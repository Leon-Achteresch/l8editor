import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { expect, it, vi } from "vitest";
import { EffectsPanel } from "./EffectsPanel";
import { focusEffectLibrary } from "./lib/library-focus-event";
import { engineCall } from "../lib/engine";
import type { EffectsPanelProps, PropertyContext, PropertyGroup } from "../inspector/types/properties";

vi.mock("../lib/engine", () => ({ engineCall: vi.fn() }));

const context: PropertyContext = { comp: 1, layer: 2, time: 0, frameRate: 30, duration: 5, start: 0, stretch: 100, busy: false, execute: async () => true };
const tree: PropertyGroup = { path: "", name: "Layer", uid: 0, children: [{ path: "transform/opacity", name: "Opacity", uid: 1, type: "scalar", value: 75, keys: [] }] };

function renderLibrary(props: Partial<EffectsPanelProps> = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(["engine", "effectValues"], [], { updatedAt: Date.now() + 60_000 });
  client.setQueryData(["engine", "effects"], [
    { id: "ec.blur.gaussian", name: "Gaussian Blur", category: "Blur" },
    { id: "ec.color.tint", name: "Tint", category: "Color" },
  ]);
  client.setQueryData(["engine", "builtinPresets"], [
    { id: "wipeInFromLeft", name: "Wipe In from Left", category: "Transitions", description: "A soft edge reveals the layer." },
    { id: "drift", name: "Drift", category: "Behaviors", description: "Gentle movement." },
  ]);
  return { client, ...render(<QueryClientProvider client={client}><EffectsPanel context={context} tree={tree} {...props} /></QueryClientProvider>) };
}

it("loads only the requested catalog when a shortcut opens the hidden library", async () => {
  const engine = vi.mocked(engineCall);
  engine.mockClear();
  engine.mockResolvedValue([{ id: "drift", name: "Drift", category: "Animation" }]);
  const client = new QueryClient();
  const panel = (active: boolean) => <QueryClientProvider client={client}><EffectsPanel context={null} active={active} /></QueryClientProvider>;
  const { rerender } = render(panel(false));
  expect(engine).not.toHaveBeenCalled();
  act(() => { focusEffectLibrary("preset"); });
  expect(engine).not.toHaveBeenCalled();
  rerender(panel(true));
  expect(await screen.findByRole("button", { name: "Drift" })).toBeTruthy();
  expect(engine.mock.calls.map(([command]) => command)).toEqual(["anim.builtinPresets"]);
  expect(screen.getByRole("button", { name: "Animationen" }).getAttribute("aria-pressed")).toBe("true");
});

it("refreshes saved effects on return while preserving the library search", async () => {
  const user = userEvent.setup();
  const engine = vi.mocked(engineCall);
  engine.mockClear();
  let saved: { path: string; name: string }[] = [];
  engine.mockImplementation(async command => command === "anim.effectPresets" ? saved : []);
  const client = new QueryClient();
  const panel = (active: boolean) => <QueryClientProvider client={client}><EffectsPanel context={null} active={active} /></QueryClientProvider>;
  const { rerender } = render(panel(true));
  await screen.findByText("Keine passenden Effekte oder Vorlagen.");
  expect(engine.mock.calls.map(([command]) => command).sort()).toEqual(["anim.effectPresets", "effect.list"]);
  const search = screen.getByRole("textbox", { name: "Effekte und Animationen suchen" });
  await user.type(search, "Licht");
  rerender(panel(false));
  engine.mockClear();
  saved = [{ path: "/saved/licht.ecpreset", name: "Weiches Licht" }];
  await act(async () => { await client.invalidateQueries({ queryKey: ["engine", "effectValues"] }); });
  expect(engine).not.toHaveBeenCalled();
  rerender(panel(true));
  expect(await screen.findByRole("button", { name: "Weiches Licht" })).toBeTruthy();
  expect(search).toHaveProperty("value", "Licht");
  expect(engine.mock.calls.map(([command]) => command)).toEqual(["anim.effectPresets"]);
});

it("searches the registry, previews the selection and applies to the explicit layer", async () => {
  const user = userEvent.setup();
  const execute = vi.fn().mockResolvedValue(true);
  const onShowProperties = vi.fn();
  renderLibrary({ context: { ...context, execute }, onShowProperties });
  await user.type(screen.getByRole("textbox", { name: "Effekte und Animationen suchen" }), "gaussian blur");
  expect(screen.queryByRole("button", { name: "Tint" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Effekt anwenden" })).toBeNull();
  await user.click(screen.getByRole("button", { name: "Gaussian Blur" }));
  expect(execute).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "Effekt anwenden" }));
  expect(execute).toHaveBeenCalledExactlyOnceWith("effect.apply", { comp: 1, layers: [2], effect: "ec.blur.gaussian" });
  expect(await screen.findByRole("status")).toHaveProperty("textContent", expect.stringContaining("Gaussian Blur hinzugefügt"));
  await user.click(screen.getByRole("button", { name: "Parameter bearbeiten" }));
  expect(onShowProperties).toHaveBeenCalledOnce();
  await user.type(screen.getByRole("textbox", { name: "Effekte und Animationen suchen" }), "not-found");
  expect(screen.getByText("Keine passenden Effekte oder Vorlagen.")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Effekt anwenden" })).toBeNull();
});

it("filters categories and resets filters from the empty state", async () => {
  const user = userEvent.setup();
  renderLibrary();
  await user.click(screen.getByRole("combobox", { name: "Kategorie" }));
  await user.click(screen.getByRole("option", { name: "Color" }));
  expect(screen.queryByRole("button", { name: "Gaussian Blur" })).toBeNull();
  expect(screen.getByRole("button", { name: "Tint" })).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Favoriten" }));
  expect(screen.getByText("Noch keine passenden Favoriten.")).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Alle anzeigen" }));
  expect(screen.getByRole("button", { name: "Gaussian Blur" })).toBeTruthy();
});

it("remembers favorites across remounts without applying them", async () => {
  const user = userEvent.setup();
  const execute = vi.fn();
  const first = renderLibrary({ context: { ...context, execute } });
  await user.click(screen.getByRole("button", { name: "Tint merken" }));
  first.unmount();
  renderLibrary({ context: { ...context, execute } });
  await user.click(screen.getByRole("button", { name: "Favoriten" }));
  expect(screen.getByRole("button", { name: "Tint" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Gaussian Blur" })).toBeNull();
  expect(execute).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "Tint aus Favoriten entfernen" }));
  expect(screen.getByText("Noch keine passenden Favoriten.")).toBeTruthy();
});

it("applies by double-click and records only successful applications in recency order", async () => {
  const user = userEvent.setup();
  const execute = vi.fn().mockResolvedValueOnce(true).mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  renderLibrary({ context: { ...context, execute } });
  await user.dblClick(screen.getByRole("button", { name: "Tint" }));
  await user.dblClick(screen.getByRole("button", { name: "Gaussian Blur" }));
  expect(execute).toHaveBeenCalledTimes(2);
  expect(await screen.findByRole("alert")).toHaveProperty("textContent", "Gaussian Blur konnte nicht angewendet werden.");
  await user.click(screen.getByRole("button", { name: "Zuletzt" }));
  expect(screen.queryByRole("button", { name: "Gaussian Blur" })).toBeNull();
  expect(screen.getByRole("button", { name: "Tint" })).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Alle" }));
  await user.dblClick(screen.getByRole("button", { name: "Gaussian Blur" }));
  await user.click(screen.getByRole("button", { name: "Zuletzt" }));
  expect(screen.getAllByRole("button", { name: /^(Tint|Gaussian Blur)$/ }).map((button) => button.textContent)).toEqual(["Gaussian BlurBlur", "TintColor"]);
});

it("browses without a target layer and blocks application while busy", async () => {
  const user = userEvent.setup();
  const execute = vi.fn();
  const first = renderLibrary({ context: null });
  await user.click(screen.getByRole("button", { name: "Tint" }));
  expect(screen.getByRole("button", { name: "Effekt anwenden" }).hasAttribute("disabled")).toBe(true);
  first.unmount();
  renderLibrary({ context: { ...context, busy: true, execute } });
  await user.dblClick(screen.getByRole("button", { name: "Tint" }));
  expect(execute).not.toHaveBeenCalled();
});

it("exposes the engine's builtin animation presets with descriptions and explicit targets", async () => {
  const user = userEvent.setup();
  const execute = vi.fn().mockResolvedValue(true);
  renderLibrary({ context: { ...context, execute } });
  await user.click(screen.getByRole("button", { name: "Animationen" }));
  expect(screen.getByRole("region", { name: "Animationsvorlagen" })).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Wipe In from Left" }));
  expect(screen.getByText("A soft edge reveals the layer.")).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Vorlage anwenden" }));
  expect(execute).toHaveBeenCalledExactlyOnceWith("anim.applyBuiltinPreset", { comp: 1, layers: [2], preset: "wipeInFromLeft" });
});

it("uses the current target and edit lock when double-clicking an already selected effect", async () => {
  const user = userEvent.setup();
  const previous = vi.fn().mockResolvedValue(true);
  const next = vi.fn().mockResolvedValue(true);
  const view = renderLibrary({ context: { ...context, execute: previous } });
  const effect = screen.getByRole("button", { name: "Tint" });
  await user.click(effect);
  const switchTarget = (busy: boolean) => view.rerender(<QueryClientProvider client={view.client}>
    <EffectsPanel context={{ ...context, layer: 3, busy, execute: next }} tree={tree} />
  </QueryClientProvider>);
  switchTarget(true);
  await user.dblClick(effect);
  expect(next).not.toHaveBeenCalled();
  switchTarget(false);
  await user.dblClick(effect);
  expect(next).toHaveBeenCalledExactlyOnceWith("effect.apply", { comp: 1, layers: [3], effect: "ec.color.tint" });
  expect(previous).not.toHaveBeenCalled();
});

it("protects existing transform animation from builtin presets", async () => {
  const user = userEvent.setup();
  const execute = vi.fn();
  const animated: PropertyGroup = { ...tree, children: [{ path: "transform/opacity", name: "Opacity", uid: 1, type: "scalar", value: 75, expression: "time * 10", keys: [] }] };
  renderLibrary({ context: { ...context, execute }, tree: animated });
  await user.click(screen.getByRole("button", { name: "Animationen" }));
  await user.dblClick(screen.getByRole("button", { name: "Drift" }));
  expect(screen.getByRole("alert")).toHaveProperty("textContent", expect.stringContaining("Vorhandene Keyframes"));
  expect(execute).not.toHaveBeenCalled();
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
  vi.mocked(engineCall).mockImplementation(async (command) => {
    if (command === "anim.effectPresets") return [];
    if (!failed) { failed = true; throw new Error("Bibliothek nicht erreichbar."); }
    return [{ id: "ec.color.tint", name: "Tint", category: "Color" }];
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><EffectsPanel context={context} /></QueryClientProvider>);
  expect(await screen.findByRole("alert")).toHaveProperty("textContent", expect.stringContaining("Bibliothek nicht erreichbar."));
  await user.click(screen.getByRole("button", { name: "Erneut laden" }));
  expect(await screen.findByRole("button", { name: "Tint" })).toBeTruthy();
  expect(screen.queryByRole("alert")).toBeNull();
});

it("prevents duplicate application while a command is pending", async () => {
  const user = userEvent.setup();
  let complete: (value: boolean) => void = () => {};
  const execute = vi.fn(() => new Promise<boolean>((resolve) => { complete = resolve; }));
  renderLibrary({ context: { ...context, execute } });
  await user.dblClick(screen.getByRole("button", { name: "Tint" }));
  expect(screen.getByRole("button", { name: "Wird angewendet …" }).hasAttribute("disabled")).toBe(true);
  await user.dblClick(screen.getByRole("button", { name: "Tint" }));
  expect(execute).toHaveBeenCalledOnce();
  complete(true);
  expect(await screen.findByRole("status")).toHaveProperty("textContent", expect.stringContaining("Tint hinzugefügt"));
});

it("keeps the searched preset when the selected layer changes and clears old feedback", async () => {
  const user = userEvent.setup();
  const execute = vi.fn().mockResolvedValue(true);
  const view = renderLibrary({ context: { ...context, execute } });
  await user.click(screen.getByRole("button", { name: "Animationen" }));
  await user.type(screen.getByRole("textbox", { name: "Effekte und Animationen suchen" }), "wipe");
  await user.dblClick(screen.getByRole("button", { name: "Wipe In from Left" }));
  expect(await screen.findByRole("status")).toBeTruthy();
  view.rerender(<QueryClientProvider client={view.client}><EffectsPanel context={{ ...context, layer: 3, execute }} tree={tree} /></QueryClientProvider>);
  expect(screen.getByRole("textbox", { name: "Effekte und Animationen suchen" })).toHaveProperty("value", "wipe");
  expect(screen.getByRole("button", { name: "Animationen" }).getAttribute("aria-pressed")).toBe("true");
  expect(screen.queryByRole("status")).toBeNull();
  await user.click(screen.getByRole("button", { name: "Vorlage anwenden" }));
  expect(execute).toHaveBeenLastCalledWith("anim.applyBuiltinPreset", { comp: 1, layers: [3], preset: "wipeInFromLeft" });
});

it("moves the selection through the results with arrow keys", async () => {
  const user = userEvent.setup();
  renderLibrary();
  await user.click(screen.getByRole("button", { name: "Gaussian Blur" }));
  await user.keyboard("{ArrowDown}");
  expect(screen.getByRole("button", { name: "Tint" })).toHaveProperty("ariaPressed", "true");
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Tint" }));
  await user.keyboard("{ArrowDown}");
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Tint" }));
  await user.keyboard("{Home}");
  expect(screen.getByRole("button", { name: "Gaussian Blur" })).toHaveProperty("ariaPressed", "true");
  expect(screen.getByRole("button", { name: "Effekt anwenden" })).toBeTruthy();
});

it("previews the first or last filtered result from search and returns to editing with Escape", async () => {
  const user = userEvent.setup();
  const execute = vi.fn();
  renderLibrary({ context: { ...context, execute } });
  const input = screen.getByRole("textbox", { name: "Effekte und Animationen suchen" });
  await user.click(input);
  await user.keyboard("{ArrowUp}");
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Tint" }));
  await user.keyboard("{Escape}");
  expect(document.activeElement).toBe(input);
  await user.keyboard("blur{ArrowDown}");
  const blur = screen.getByRole("button", { name: "Gaussian Blur" });
  expect(document.activeElement).toBe(blur);
  expect(blur.getAttribute("aria-pressed")).toBe("true");
  await user.keyboard("{Escape}");
  expect(document.activeElement).toBe(input);
  expect(input).toHaveProperty("value", "blur");
  expect(execute).not.toHaveBeenCalled();
});

it("keeps text editing, composition, modified arrows and empty results in the search field", async () => {
  const user = userEvent.setup();
  renderLibrary();
  const input = screen.getByRole("textbox", { name: "Effekte und Animationen suchen" });
  await user.type(input, "blur");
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
  await user.click(await screen.findByRole("button", { name: "Soft" }));
  expect(screen.getByText("Ziel: Hero")).toBeTruthy();
  expect(execute).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "Startwerte hinzufügen" }));
  expect(execute).toHaveBeenCalledExactlyOnceWith("anim.applyPreset", { comp: 1, layers: [2], path: "/tmp/Soft.ecpreset", effectValuesOnly: true, expectedRevision: 8 });
  await user.click(await screen.findByRole("button", { name: "Broken" }));
  expect(screen.getByRole("alert").textContent).toBe("Datei fehlt");
  expect(screen.getByRole("button", { name: "Startwerte hinzufügen" }).hasAttribute("disabled")).toBe(true);
});
