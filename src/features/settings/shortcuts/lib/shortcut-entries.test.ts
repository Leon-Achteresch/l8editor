import { expect, it } from "vitest";
import { filterShortcuts, groupShortcuts, shortcutEntries, shortcutOwners } from "./shortcut-entries";
import { PREMIERE_PRESET } from "./shortcut-presets";
import { testCommand, testList } from "../test/shortcut-list";

const GERMAN = new Map([["BracketLeft", "ü"], ["Slash", "-"], ["Minus", "ß"], ["KeyD", "d"]]);

it("offers only commands that do something in this app", () => {
  const entries = shortcutEntries(testList([
    testCommand("edit.duplicate", ["Cmd+D"]),
    testCommand('window.panel {"panel":"info"}', ["Cmd+2"]),
    testCommand("view.rulers", ["Cmd+R"]),
    testCommand("app.quit", ["Cmd+Q"]),
    testCommand('app.settings {"page":"labels"}', []),
    testCommand('app.settings {"page":"general"}', ["Cmd+Alt+;"]),
    testCommand("layer.timing", [], { path: ["Commands"] }),
    testCommand("time.nextFrame", ["PageDown"], { path: ["Commands"] }),
  ]), null);
  expect(entries.map((entry) => [entry.label, entry.group])).toEqual([["Duplizieren", "Bearbeiten"], ["Einstellungen", "Bearbeiten"], ["1 Frame vor", "Abspielkopf"]]);
});

it("reports conflicts between overlapping areas but not between separate panels", () => {
  const entries = shortcutEntries(testList([
    testCommand("edit.duplicate", ["Cmd+D"]),
    testCommand("edit.splitLayer", ["Cmd+D"]),
    testCommand("editor.a", ["X"], { scope: "Timeline" }),
    testCommand("editor.b", ["X"], { scope: "Composition" }),
  ]), null);
  expect(entries.map((entry) => entry.conflicts)).toEqual([["Ebene teilen"], ["Duplizieren"], [], []]);
  expect(filterShortcuts(entries, "conflicts", "")).toHaveLength(2);
});

it("recognises the same physical key on a German keyboard", () => {
  const entries = shortcutEntries(testList([testCommand("edit.duplicate", ["Cmd+Shift+/"]), testCommand("edit.splitLayer", [])]), GERMAN);
  const split = entries[1];
  if (!split) throw new Error("Missing entry");
  expect(shortcutOwners(entries, split, "Physical+Cmd+Shift+/", GERMAN).map((owner) => [owner.entry.label, owner.remaining])).toEqual([["Duplizieren", []]]);
  expect(shortcutOwners(entries, split, "Cmd+Shift+D", GERMAN)).toEqual([]);
});

it("keeps the other keys of a command that loses one", () => {
  const entries = shortcutEntries(testList([testCommand("time.nextFrame", ["PageDown", "Cmd+ArrowRight"]), testCommand("edit.splitLayer", [])]), null);
  const split = entries[1];
  if (!split) throw new Error("Missing entry");
  expect(shortcutOwners(entries, split, "PageDown", null)[0]?.remaining).toEqual(["Cmd+ArrowRight"]);
});

it("marks changes against the active preset", () => {
  const split = testCommand("edit.splitLayer", ["Cmd+K"], { defaults: ["Cmd+Shift+D"] });
  expect(shortcutEntries(testList([split]), null)[0]?.changed).toBe(true);
  expect(shortcutEntries(testList([split], PREMIERE_PRESET.name), null)[0]?.changed).toBe(false);
});

it("searches labels, original names and keys across every command", () => {
  const entries = shortcutEntries(testList([testCommand("edit.duplicate", ["Cmd+D"], { label: "Duplicate" }), testCommand("edit.splitLayer", [], { label: "Split Layer" })]), null);
  expect(filterShortcuts(entries, "assigned", "").map((entry) => entry.label)).toEqual(["Duplizieren"]);
  expect(filterShortcuts(entries, "assigned", "split").map((entry) => entry.label)).toEqual(["Ebene teilen"]);
  expect(filterShortcuts(entries, "assigned", "strg d").map((entry) => entry.label)).toEqual(["Duplizieren"]);
  expect(groupShortcuts(entries).map((group) => group.title)).toEqual(["Bearbeiten"]);
});
