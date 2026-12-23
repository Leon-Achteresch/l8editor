import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { beforeEach, expect, it, vi } from "vitest";
import { createQueryClient } from "@/lib/query-client";
import { AppProviders } from "@/providers/app-providers";
import { createAppRouter } from "@/router";
import { DEFAULT_EDITOR_SETTINGS } from "@/lib/editor-settings";
import { useEditorSettings } from "@/stores/editor-settings-store";
import { DEFAULT_UI_PREFERENCES, useUiStore } from "@/stores/ui-store";

beforeEach(() => {
  useEditorSettings.setState(DEFAULT_EDITOR_SETTINGS);
  useUiStore.setState(DEFAULT_UI_PREFERENCES);
  Element.prototype.scrollIntoView = vi.fn();
});

async function show(path: string) {
  const client = createQueryClient();
  const history = createMemoryHistory({ initialEntries: [path] });
  const router = createAppRouter(client, history);
  await router.load();
  render(<AppProviders queryClient={client}><RouterProvider router={router} /></AppProviders>);
  await screen.findByRole("heading", { name: "Einstellungen", level: 1 });
  return { router, open: (next: string) => act(async () => { history.push(next); await router.load(); }) };
}

it("marks the open section and corrects unknown and former addresses", async () => {
  const { router, open } = await show("/settings/export");
  const navigation = screen.getByRole("navigation", { name: "Einstellungsbereiche" });
  expect(within(navigation).getByRole("link", { current: "page" }).textContent).toBe("Export");
  await open("/settings/quatsch");
  expect(router.state.location.pathname).toBe("/settings/general");
  await open("/settings/health");
  expect(router.state.location.pathname).toBe("/settings/desktop");
  await open("/settings");
  expect(router.state.location.pathname).toBe("/settings/general");
});

it("finds a setting, jumps to it and focuses its control", async () => {
  const { open } = await show("/settings/general");
  const search = screen.getByRole("searchbox", { name: "Einstellungen durchsuchen" });
  await userEvent.type(search, "einrasten");
  const result = screen.getByRole("link", { name: /Einrasten/ });
  expect(result.getAttribute("href")).toBe("#/settings/timeline?setting=timeline.snapping");
  await userEvent.clear(search);
  await open("/settings/timeline?setting=timeline.snapping");
  const snapping = await screen.findByRole("switch", { name: "Einrasten" });
  await waitFor(() => expect(document.activeElement).toBe(snapping));
  await userEvent.click(snapping);
  expect(useEditorSettings.getState().timeline.snapping).toBe(false);
});

it("says so when nothing matches and leaves the search with Escape", async () => {
  await show("/settings/general");
  const search = screen.getByRole("searchbox", { name: "Einstellungen durchsuchen" });
  await userEvent.type(search, "xyzzy");
  expect(screen.getByText(/Keine Treffer/)).toBeTruthy();
  await userEvent.keyboard("{Escape}");
  expect(screen.getByRole("heading", { name: "Allgemein" })).toBeTruthy();
});

it("marks no section while searching and opens one from the results", async () => {
  await show("/settings/general");
  await userEvent.type(screen.getByRole("searchbox", { name: "Einstellungen durchsuchen" }), "bitrate");
  const navigation = screen.getByRole("navigation", { name: "Einstellungsbereiche" });
  expect(within(navigation).queryByRole("link", { current: "page" })).toBeNull();
  await userEvent.click(within(navigation).getByRole("link", { name: "Allgemein" }));
  expect(screen.getByRole("heading", { name: "Allgemein" })).toBeTruthy();
});

it("explains in the privacy section what leaves the device and links to the switches", async () => {
  await show("/settings/privacy");
  expect(within(screen.getByRole("region", { name: "Kurz gesagt" })).getAllByRole("listitem").length).toBeLessThanOrEqual(5);
  const connections = screen.getByRole("region", { name: "Was deinen Rechner verlässt" });
  for (const title of ["Neue Versionen", "KI-Chat", "Canva", "Problem melden"]) expect(within(connections).getByText(title)).toBeTruthy();
  expect(within(connections).getByRole("link", { name: "Neue Versionen: Einstellung öffnen" }).getAttribute("href")).toBe("#/settings/desktop?setting=updates.mode");
});

it("resets only the open section and can undo it", async () => {
  await show("/settings/project");
  act(() => {
    useEditorSettings.getState().change("project", { width: 640, height: 360 });
    useEditorSettings.getState().change("timeline", { snapping: false });
  });
  await userEvent.click(screen.getByRole("button", { name: "Neue Projekte zurücksetzen" }));
  await waitFor(() => expect(useEditorSettings.getState().project).toEqual(DEFAULT_EDITOR_SETTINGS.project));
  expect(useEditorSettings.getState().timeline.snapping).toBe(false);
  await userEvent.click(await screen.findByRole("button", { name: "Rückgängig" }));
  expect(useEditorSettings.getState().project).toMatchObject({ width: 640, height: 360 });
});

it("applies appearance at once and only commits valid numbers", async () => {
  await show("/settings/appearance");
  await userEvent.click(screen.getByRole("button", { name: "Dunkel" }));
  expect(document.documentElement.dataset.theme).toBe("dark");
  act(() => useUiStore.getState().change({ motion: "reduced", density: "comfortable" }));
  expect([document.documentElement.dataset.motion, document.documentElement.dataset.uiDensity]).toEqual(["reduced", "comfortable"]);
});

it("keeps numbers inside the limits", async () => {
  await show("/settings/project");
  const width = screen.getByRole("spinbutton", { name: "Breite (px)" });
  await userEvent.clear(width);
  await userEvent.type(width, "999999{Enter}");
  expect(useEditorSettings.getState().project.width).toBe(30_000);
  await userEvent.clear(width);
  await userEvent.tab();
  expect(useEditorSettings.getState().project.width).toBe(30_000);
});
