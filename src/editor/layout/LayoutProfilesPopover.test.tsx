import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { LayoutProfilesWorkspace } from "./test/LayoutProfilesWorkspace";
import { LAYOUT_PROFILES_KEY, readLayoutProfiles, writeLayoutProfiles } from "./lib/layout-profile-storage";
import { STACKED_LAYOUT_QUERY } from "./hooks/use-stacked-layout";
import type { LayoutProfileSizes } from "./types/layout-profiles";

vi.mock("@/convex/sync/lib/browser-settings", () => ({ persistBrowserSettings: vi.fn() }));

const sizes: LayoutProfileSizes = {
  columns: { "editor-layout-main": 70, "editor-layout-inspector": 30 },
  rows: { "editor-layout-stage": 60, "editor-layout-timeline": 40 },
  stage: { "editor-layout-project": 35, "editor-layout-viewer": 65 },
};
const currentColumnsKey = "react-resizable-panels:l8-editor-layout-columns";
const separatorNames = ["Breite Inspector", "Höhe Timeline", "Breite Bibliothek"];
const proportions = () => separatorNames.map((name) => Number(screen.getByRole("separator", { name }).getAttribute("aria-valuenow")));

beforeEach(() => {
  vi.spyOn(window, "matchMedia").mockImplementation((query) => ({ matches: false, media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() }) as unknown as MediaQueryList);
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(1200);
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(800);
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    return this.getAttribute("role") === "separator" ? new DOMRect(10_000, 10_000, 1, 100) : DOMRect.fromRect({ width: 1200, height: 800 });
  });
});
afterEach(() => { localStorage.clear(); vi.restoreAllMocks(); });

it("captures two real layouts, applies only on request, preserves panels and persists the applied sizes", async () => {
  const user = userEvent.setup();
  const view = render(<LayoutProfilesWorkspace />);
  const viewer = screen.getByRole("region", { name: "Vorschau" });
  const initial = proportions();
  await user.click(screen.getByRole("button", { name: "Panelgrößen" }));
  await user.type(screen.getByRole("textbox", { name: "Profilname" }), "Text");
  await user.click(screen.getByRole("button", { name: "Aktuelle Größen speichern" }));
  expect(readLayoutProfiles().profiles.map((profile) => profile.name)).toEqual(["Text"]);
  await user.keyboard("{Escape}");
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Panelgrößen" }));
  for (const name of separatorNames) {
    screen.getByRole("separator", { name }).focus();
    await user.keyboard("{ArrowLeft}{ArrowDown}");
  }
  const changed = proportions();
  expect(changed).not.toEqual(initial);
  await user.click(screen.getByRole("button", { name: "Panelgrößen" }));
  await user.type(screen.getByRole("textbox", { name: "Profilname" }), "Animation");
  await user.click(screen.getByRole("button", { name: "Aktuelle Größen speichern" }));
  expect(readLayoutProfiles().profiles.map((profile) => profile.name)).toEqual(["Text", "Animation"]);
  await user.click(screen.getByRole("combobox", { name: "Größenprofil" }));
  await user.click(screen.getByRole("option", { name: "Text" }));
  expect(proportions()).toEqual(changed);
  await user.click(screen.getByRole("button", { name: "Anwenden" }));
  proportions().forEach((value, index) => expect(value).toBeCloseTo(initial[index], 2));
  expect(screen.getByRole("region", { name: "Vorschau" })).toBe(viewer);
  const saved = JSON.parse(localStorage.getItem(currentColumnsKey) ?? "{}");
  expect(saved["editor-layout-main"]).toBeCloseTo(initial[0], 2);
  view.unmount();
  render(<LayoutProfilesWorkspace />);
  proportions().forEach((value, index) => expect(value).toBeCloseTo(initial[index], 2));
  expect(readLayoutProfiles().profiles).toHaveLength(2);
});

it("retains legacy current-size data on mount and rejects duplicate names without overwriting a profile", async () => {
  const user = userEvent.setup();
  const raw = JSON.stringify(sizes.columns);
  localStorage.setItem(currentColumnsKey, raw);
  writeLayoutProfiles([{ name: "Text", sizes }]);
  render(<LayoutProfilesWorkspace />);
  expect(localStorage.getItem(currentColumnsKey)).toBe(raw);
  expect(proportions()[0]).toBeCloseTo(70, 2);
  const original = localStorage.getItem(LAYOUT_PROFILES_KEY);
  await user.click(screen.getByRole("button", { name: "Panelgrößen" }));
  expect(screen.getByRole("button", { name: "Aktuelle Größen speichern" })).toHaveProperty("disabled", true);
  await user.type(screen.getByRole("textbox", { name: "Profilname" }), " text ");
  await user.click(screen.getByRole("button", { name: "Aktuelle Größen speichern" }));
  expect(screen.getByRole("alert").textContent).toContain("bereits vergeben");
  expect(localStorage.getItem(LAYOUT_PROFILES_KEY)).toBe(original);
  expect(localStorage.getItem(currentColumnsKey)).toBe(raw);
});

it("applies valid extreme percentages through existing pixel minimums and percentage maximums", async () => {
  writeLayoutProfiles([{ name: "Extrem", sizes: {
    columns: { "editor-layout-main": 0, "editor-layout-inspector": 100 },
    rows: { "editor-layout-stage": 0, "editor-layout-timeline": 100 },
    stage: { "editor-layout-project": 100, "editor-layout-viewer": 0 },
  } }]);
  const user = userEvent.setup();
  render(<LayoutProfilesWorkspace />);
  await user.click(screen.getByRole("button", { name: "Panelgrößen" }));
  await user.click(screen.getByRole("combobox", { name: "Größenprofil" }));
  await user.click(screen.getByRole("option", { name: "Extrem" }));
  await user.click(screen.getByRole("button", { name: "Anwenden" }));
  const [main, stage, library] = proportions();
  expect(main).toBeGreaterThanOrEqual(60);
  expect(main).toBeLessThanOrEqual(80);
  // JSDOM gives each child the mocked bounds; the library sums those panel sizes.
  const rowHeight = [...document.querySelectorAll(".editor-layout-rows > [data-panel]")].reduce((sum, panel) => sum + panel.getBoundingClientRect().height, 0);
  expect(stage / 100 * rowHeight).toBeGreaterThanOrEqual(220);
  expect((100 - stage) / 100 * rowHeight).toBeGreaterThanOrEqual(160);
  expect(library).toBeGreaterThan(0);
  expect(library).toBeLessThanOrEqual(40);
  expect(JSON.parse(localStorage.getItem(currentColumnsKey) ?? "{}")["editor-layout-main"]).toBeCloseTo(main, 2);
  expect(readLayoutProfiles().profiles[0].sizes.columns["editor-layout-main"]).toBe(0);
});

it("requires explicit recovery for incompatible profiles and resets only that store", async () => {
  const raw = '{"version":0,"profiles":["old"]}';
  localStorage.setItem(LAYOUT_PROFILES_KEY, raw);
  localStorage.setItem(currentColumnsKey, JSON.stringify(sizes.columns));
  const user = userEvent.setup();
  render(<LayoutProfilesWorkspace />);
  const before = proportions();
  await user.click(screen.getByRole("button", { name: "Panelgrößen" }));
  expect(screen.getByRole("alert")).toBeTruthy();
  await user.type(screen.getByRole("textbox", { name: "Profilname" }), "Text");
  expect(screen.getByRole("button", { name: "Aktuelle Größen speichern" })).toHaveProperty("disabled", true);
  expect(localStorage.getItem(LAYOUT_PROFILES_KEY)).toBe(raw);
  await user.click(screen.getByRole("button", { name: "Profilspeicher zurücksetzen" }));
  expect(readLayoutProfiles()).toEqual({ profiles: [], problem: null });
  expect(proportions()).toEqual(before);
  expect(JSON.parse(localStorage.getItem(currentColumnsKey) ?? "{}")).toEqual(sizes.columns);
});

it("retains saved profiles and current sizes when a new profile cannot be persisted", async () => {
  writeLayoutProfiles([{ name: "Text", sizes }]);
  const original = localStorage.getItem(LAYOUT_PROFILES_KEY);
  const user = userEvent.setup();
  render(<LayoutProfilesWorkspace />);
  const before = proportions();
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new DOMException("Quota", "QuotaExceededError"); });
  await user.click(screen.getByRole("button", { name: "Panelgrößen" }));
  await user.type(screen.getByRole("textbox", { name: "Profilname" }), "Animation");
  await user.click(screen.getByRole("button", { name: "Aktuelle Größen speichern" }));
  expect(screen.getByRole("alert").textContent).toContain("nicht gespeichert");
  expect(localStorage.getItem(LAYOUT_PROFILES_KEY)).toBe(original);
  expect(proportions()).toEqual(before);
});

it("updates profiles after external storage changes without applying or retaining a stale selection", async () => {
  writeLayoutProfiles([{ name: "Text", sizes }]);
  const user = userEvent.setup();
  render(<LayoutProfilesWorkspace />);
  const before = proportions();
  await user.click(screen.getByRole("button", { name: "Panelgrößen" }));
  await user.click(screen.getByRole("combobox", { name: "Größenprofil" }));
  await user.click(screen.getByRole("option", { name: "Text" }));
  act(() => {
    writeLayoutProfiles([]);
    window.dispatchEvent(new StorageEvent("storage", { key: LAYOUT_PROFILES_KEY }));
  });
  expect(screen.getByRole("combobox", { name: "Größenprofil" }).textContent).toContain("Profil wählen");
  expect(screen.getByRole("button", { name: "Anwenden" })).toHaveProperty("disabled", true);
  expect(proportions()).toEqual(before);
});

it("deletes only the selected profile and leaves the displayed layout untouched", async () => {
  writeLayoutProfiles([{ name: "Text", sizes }, { name: "Animation", sizes }]);
  const user = userEvent.setup();
  const view = render(<LayoutProfilesWorkspace />);
  const before = proportions();
  await user.click(screen.getByRole("button", { name: "Panelgrößen" }));
  await user.click(screen.getByRole("combobox", { name: "Größenprofil" }));
  await user.click(screen.getByRole("option", { name: "Text" }));
  await user.click(screen.getByRole("button", { name: "Profil löschen" }));
  expect(readLayoutProfiles().profiles.map((profile) => profile.name)).toEqual(["Animation"]);
  expect(proportions()).toEqual(before);
  view.unmount(); render(<LayoutProfilesWorkspace />);
  expect(readLayoutProfiles().profiles.map((profile) => profile.name)).toEqual(["Animation"]);
});

it("blocks capture and application in the stacked layout while keeping profiles available", async () => {
  writeLayoutProfiles([{ name: "Text", sizes }]);
  vi.mocked(window.matchMedia).mockImplementation((query) => ({ matches: query === STACKED_LAYOUT_QUERY, media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() }) as unknown as MediaQueryList);
  const raw = localStorage.getItem(LAYOUT_PROFILES_KEY);
  const user = userEvent.setup();
  render(<LayoutProfilesWorkspace />);
  await user.click(screen.getByRole("button", { name: "Panelgrößen" }));
  await user.type(screen.getByRole("textbox", { name: "Profilname" }), "Mobile");
  expect(screen.getByRole("button", { name: "Aktuelle Größen speichern" })).toHaveProperty("disabled", true);
  await user.click(screen.getByRole("combobox", { name: "Größenprofil" }));
  await user.click(screen.getByRole("option", { name: "Text" }));
  expect(screen.getByRole("button", { name: "Anwenden" })).toHaveProperty("disabled", true);
  expect(localStorage.getItem(LAYOUT_PROFILES_KEY)).toBe(raw);
});
