import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { engineCall } from "@/editor/lib/engine";
import { ShortcutSettings } from "./shortcut-settings";
import { DEFAULT_PRESET, OWN_PRESET, presetTemplate } from "./lib/shortcut-presets";
import { testCommand, testList } from "./test/shortcut-list";
import type { ShortcutList } from "./types/shortcut-table";

vi.mock("@tauri-apps/api/core", () => ({ isTauri: () => true, invoke: vi.fn() }));
vi.mock("@/editor/lib/engine", () => ({ engineCall: vi.fn() }));

let list: ShortcutList;

function changes() {
  return vi.mocked(engineCall).mock.calls.filter(([command]) => command !== "shortcuts.list");
}

function show() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><ShortcutSettings /></QueryClientProvider>);
}

async function row(name: string) {
  const title = await screen.findByText(name, { selector: "strong" });
  const element = title.closest<HTMLElement>(".settings-row");
  if (!element) throw new Error(`Missing row ${name}`);
  return within(element);
}

beforeEach(() => {
  list = testList([testCommand("edit.duplicate", ["Cmd+D"]), testCommand("edit.splitLayer", ["Cmd+Shift+D"]), testCommand("edit.undo", ["Cmd+Z"])]);
  vi.mocked(engineCall).mockImplementation((command) => Promise.resolve(command === "shortcuts.list" ? list : command === "shortcuts.export" ? { format: "l8engine-shortcuts", version: 1, name: list.preset, overrides: {} } : {}));
});

it("records a new shortcut in an own preset and leaves the template untouched", async () => {
  show();
  const duplicate = await row("Duplizieren");
  await userEvent.click(duplicate.getByRole("button", { name: /Strg D/ }));
  fireEvent.keyDown(window, { key: "Control", code: "ControlLeft", ctrlKey: true });
  fireEvent.keyDown(window, { key: "j", code: "KeyJ", ctrlKey: true });
  await waitFor(() => expect(changes()).toEqual([
    ["shortcuts.preset", { op: "new", name: OWN_PRESET }],
    ["shortcuts.set", { command: "edit.duplicate", keys: ["Cmd+J"] }],
  ]));
});

it("asks before it takes a shortcut away from another command", async () => {
  list = { ...list, preset: "Meine", presets: [DEFAULT_PRESET, "Meine"] };
  show();
  const duplicate = await row("Duplizieren");
  await userEvent.click(duplicate.getByRole("button", { name: /Strg D/ }));
  fireEvent.keyDown(window, { key: "z", code: "KeyZ", ctrlKey: true });
  expect(duplicate.getByRole("alert").textContent).toContain("Strg Z gehört schon zu „Rückgängig“.");
  expect(changes()).toEqual([]);
  await userEvent.click(duplicate.getByRole("button", { name: "Hierher verschieben" }));
  await waitFor(() => expect(changes()).toEqual([
    ["shortcuts.set", { command: "edit.undo", keys: [] }],
    ["shortcuts.set", { command: "edit.duplicate", keys: ["Cmd+Z"] }],
  ]));
});

it("cancels with Escape, lets Tab move on and explains keys that cannot be used", async () => {
  show();
  const duplicate = await row("Duplizieren");
  const button = duplicate.getByRole("button", { name: /Strg D/ });
  await userEvent.click(button);
  fireEvent.keyDown(window, { key: "Escape", code: "Escape" });
  expect(duplicate.queryByText("Tasten drücken …")).toBeNull();
  await userEvent.click(duplicate.getByRole("button", { name: /Strg D/ }));
  expect(fireEvent.keyDown(window, { key: "Tab", code: "Tab" })).toBe(true);
  expect(duplicate.queryByText("Tasten drücken …")).toBeNull();
  await userEvent.click(duplicate.getByRole("button", { name: /Strg D/ }));
  fireEvent.keyDown(window, { key: "p", code: "KeyP", ctrlKey: true, shiftKey: true });
  expect(duplicate.getByRole("alert").textContent).toContain("Befehlszentrale");
  expect(changes()).toEqual([]);
});

it.each(["Premiere Pro", "After Effects"])("offers the %s preset next to the own default and loads it once", async (name) => {
  show();
  await userEvent.click(await screen.findByRole("combobox", { name: "Vorlage" }));
  await userEvent.click(await screen.findByRole("option", { name }));
  await waitFor(() => expect(changes()).toEqual([["shortcuts.import", { preset: presetTemplate(name) }]]));
});

it("imports a shortcut file and rejects foreign files", async () => {
  show();
  const input = await screen.findByLabelText("Tastenkürzel importieren");
  await userEvent.upload(input, new File(['{"format":"other"}'], "a.json", { type: "application/json" }));
  await waitFor(() => expect(changes()).toEqual([]));
  const preset = { format: "l8engine-shortcuts", version: 1, name: "Team", overrides: { "edit.duplicate": ["Cmd+J"] } };
  await userEvent.upload(input, new File([JSON.stringify(preset)], "b.json", { type: "application/json" }));
  await waitFor(() => expect(changes()).toEqual([["shortcuts.import", { preset }]]));
});

it("records a further shortcut at its own button and stops when the focus leaves", async () => {
  show();
  const duplicate = await row("Duplizieren");
  await userEvent.click(duplicate.getByRole("button", { name: "Weiteres Kürzel" }));
  expect(document.activeElement).toBe(duplicate.getByRole("button", { name: /Neue Tasten/ }));
  const search = screen.getByRole("searchbox", { name: "Befehl oder Taste suchen" });
  await userEvent.click(search);
  expect(duplicate.queryByText("Tasten drücken …")).toBeNull();
  await userEvent.keyboard("d");
  expect(search).toHaveProperty("value", "d");
  expect(changes()).toEqual([]);
});
