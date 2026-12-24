import { expect, it, vi } from "vitest";
import { createCommandSearch } from "@/lib/command-search";
import { editorCommandActions } from "./editor-command-actions";

it("shares enabled state, categories and shortcuts without dispatching unavailable commands", () => {
  const run = vi.fn();
  const undo = { id: "edit.undo", label: "Rückgängig", enabled: true, params: "{}", why: null };
  const redo = { ...undo, id: "edit.redo", label: "Wiederholen", enabled: false, why: "Keine Änderung vorhanden" };
  const actions = editorCommandActions([undo, redo], [{ key: "undo", command: "edit.undo", label: "Rückgängig", scope: "Editor", keys: ["Ctrl+Z"] }], false, run);
  expect(actions[0]).toMatchObject({ group: "Bearbeiten", menuGroup: "Bearbeiten", hint: "Ctrl+Z", disabled: false });
  actions[0].onSelect(); actions[1].onSelect();
  expect(run).toHaveBeenCalledExactlyOnceWith(undo);
  expect(actions[1]).toMatchObject({ disabled: true, reason: "Keine Änderung vorhanden" });
  const busy = editorCommandActions([undo], [], true, run);
  busy[0].onSelect();
  expect(run).toHaveBeenCalledTimes(1);
});

it("makes commands beyond the curated menus searchable without duplicating them", () => {
  const actions = editorCommandActions([{ id: "layer.custom", label: "Custom", enabled: true, params: "{}", why: null }], [], false, vi.fn());
  expect(actions).toHaveLength(1);
  expect(actions[0]).toMatchObject({ group: "Ebene", keywords: ["layer.custom", "Custom"] });
  expect(actions[0].menuGroup).toBeUndefined();
});

it("uses concise German menu labels while retaining the engine label for search", () => {
  const actions = editorCommandActions([{ id: "comp.new", label: "New Composition...", enabled: true, params: "{}", why: null }], [], false, vi.fn());
  expect(actions[0]).toMatchObject({ label: "Neue Komposition …", keywords: ["comp.new", "New Composition..."] });
});

it("keeps the first assigned shortcut when a command has several parameterized bindings", () => {
  const binding = { key: "first", command: "comp.new", label: "New", scope: "Editor", keys: ["Ctrl+N"] };
  const actions = editorCommandActions([{ id: "comp.new", label: "New", enabled: true, params: "{}", why: null }],
    [binding, { ...binding, key: "second", keys: ["F2"] }], false, vi.fn());
  expect(actions[0].hint).toBe("Ctrl+N");
});

it("offers CSV variants once in the composition menu and hides the check query", () => {
  const command = (id: string, label: string) => ({ id, label, enabled: true, params: "{}", why: null });
  const actions = editorCommandActions([command("variants.queue", "Queue CSV Variants"), command("variants.plan", "Check CSV variants")], [], false, vi.fn());
  expect(actions).toHaveLength(1);
  expect(actions[0]).toMatchObject({ label: "Varianten aus CSV …", menuGroup: "Komposition" });
});

it("offers timeline interchange once in the file menu and hides the format query", () => {
  const command = (id: string, label: string) => ({ id, label, enabled: true, params: "{}", why: null });
  const actions = editorCommandActions([
    command("file.importTimeline", "Adobe Premiere Pro Project..."),
    command("file.exportTimeline", "Adobe Premiere Pro Project..."),
    command("file.timelineFormats", "Timeline Interchange Formats"),
  ], [], false, vi.fn());
  expect(actions.map(action => [action.label, action.menuGroup])).toEqual([
    ["Schnittliste importieren …", "Datei"],
    ["Schnittliste exportieren …", "Datei"],
  ]);
});

it("hides commands that the engine only hands on to a window this app does not have", () => {
  const command = (id: string) => ({ id, label: id, enabled: true, params: "{}", why: null });
  const ids = ["file.newFromTemplate", "anim.browsePresets", "effect.manage", "layer.openLayer", "layer.style.options", "comp.flowchart", "playback.audio", "playback.cacheWhenIdle", "project.deleteWithoutConfirmation"];
  expect(editorCommandActions([...ids, "playback.toggle"].map(command), [], false, vi.fn()).map((action) => action.id)).toEqual(["playback.toggle"]);
});

it("finds a new mask by everyday words but keeps cutting first", () => {
  const command = (id: string) => ({ id, label: id, enabled: true, params: "{}", why: null });
  const search = createCommandSearch(editorCommandActions(["layer.addMask", "edit.cut"].map(command), [], false, vi.fn()));
  const found = (query: string) => search(query).map((action) => action.label);
  for (const query of ["ausschneiden", "ausschn"]) expect(found(query)).toEqual(["Ausschneiden", "Neue Maske"]);
  for (const query of ["freistellen", "Ausschnitt"]) expect(found(query)).toEqual(["Neue Maske"]);
});

it("leaves relinking to the open notice", () => {
  const command = (id: string) => ({ id, label: id, enabled: true, params: "{}", why: null });
  expect(editorCommandActions([command("footage.missing"), command("footage.relink"), command("file.relinkFootage")], [], false, vi.fn())).toEqual([]);
});

it("finds commands by everyday words and explains in German why one is unavailable", () => {
  const actions = editorCommandActions([{ id: "layer.sequence", label: "Sequence Layers...", enabled: false, params: "{}", why: "select two or more layers" }], [], false, vi.fn());
  expect(actions[0]).toMatchObject({ label: "Clips aneinanderreihen …", reason: "Wähle mindestens zwei Clips aus." });
  expect(actions[0].keywords).toContain("hintereinander");
});

it("offers only named commands and engine menu entries that work without input", () => {
  const command = (id: string, params: string, menu?: string[]) => ({ id, label: id, enabled: true, params, menu, why: null });
  const actions = editorCommandActions([
    command("keys.select", "{keys: [{layer, prop: uid | path (or `path`), time}], add?, toggle?: bool (in or out)}", []),
    command("keys.transform", "{timeScale?, dim? | dims?: [d…]}", []),
    command("layer.trackMatte", "{layers?, op: none|alpha}", ["Layer"]),
    command("keys.timeReverse", "{}", ["Animation"]),
    command("layer.autoTrace", "{layer?, channel?: alpha|luma (default alpha), threshold? %}", ["Layer"]),
    command("layer.rename", "{layer?, name}", ["Layer"]),
    command("window.saveWorkspaceAs", "{name}", ["Window"]),
    command("file.exportLottie", "{comp?, path (.json or .lottie)}", ["File"]),
    command("file.runScript", "{path (.jsx/.js JavaScript)}", ["File"]),
    command("layer.mask.shape", "{rect}", ["Layer"]),
  ], [], false, vi.fn());
  expect(actions.map((action) => action.id)).toEqual(["keys.timeReverse", "layer.autoTrace", "layer.rename", "file.exportLottie"]);
});

it.each(["Am Abspielkopf teilen", "schneiden", "trennen"])("finds cutting a clip under „%s“", (query) => {
  const command = (id: string, label: string) => ({ id, label, enabled: true, params: "{}", why: null });
  const search = createCommandSearch(editorCommandActions([command("edit.cut", "Cut"), command("edit.splitLayer", "Split Layer"), command("layer.rename", "Rename")], [], false, vi.fn()));
  const found = search(query).map((action) => action.id);
  expect(found).toContain("edit.splitLayer");
  expect(found).not.toContain("layer.rename");
});
