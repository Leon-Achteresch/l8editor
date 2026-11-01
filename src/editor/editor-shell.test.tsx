import { QueryClient } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { AppProviders } from "@/providers/app-providers";
import { AppShell } from "@/features/shell/app-shell";
import { Editor } from "./editor";

const editorState = {
  snapshot: null, commands: [], bindings: [], frame: null, busy: false,
  error: null, result: null, previewRevision: 0, execute: vi.fn().mockResolvedValue(true),
};

vi.mock("./hooks/use-editor", () => ({ useEditor: () => editorState }));

function renderEditor() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<AppProviders queryClient={queryClient}><AppShell><Editor /></AppShell></AppProviders>);
}

it("keeps project actions and the compact L8 menu in the header", async () => {
  editorState.execute.mockClear();
  const user = userEvent.setup();
  renderEditor();
  const header = screen.getByRole("banner");
  expect(within(header).getByRole("navigation", { name: "Projektpfad" })).toBeTruthy();
  expect(within(header).getByRole("button", { name: "Befehle suchen …" })).toBeTruthy();
  expect(within(header).queryByRole("menubar", { name: "Editormenü" })).toBeNull();
  expect(screen.queryByRole("menubar")).toBeNull();
  expect(within(header).getByRole("button", { name: "L8-Menü" })).toBeTruthy();
  await user.click(within(header).getByRole("button", { name: "Komposition" }));
  expect(screen.getByRole("dialog", { name: "Neue Komposition" })).toBeTruthy();
  expect(editorState.execute).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "Komposition erstellen" }));
  expect(editorState.execute).toHaveBeenCalledExactlyOnceWith("comp.new", { name: "Neue Komposition", width: 1920, height: 1080, frameRate: 30, duration: 5 });
});

it("focuses the new timeline through the restored navigation rail and opens workspace search", async () => {
  const user = userEvent.setup();
  Element.prototype.scrollIntoView = vi.fn();
  const { container } = renderEditor();
  const navigation = screen.getByRole("navigation", { name: "Arbeitsbereiche" });
  await user.click(within(navigation).getByRole("button", { name: "Timeline" }));
  expect(document.activeElement).toBe(container.querySelector(".timeline-workspace"));
  await user.click(screen.getByRole("button", { name: "Befehle suchen …" }));
  expect(await screen.findByRole("dialog", { name: "Befehlszentrale" })).toBeTruthy();
});


it("shows editing tabs without a technical command console", () => {
  renderEditor();
  const tabs = screen.getByRole("tablist", { name: "Inspector-Bereiche" });
  expect(within(tabs).getAllByRole("tab").map((tab) => tab.textContent)).toEqual(["Eigenschaften", "Effekte"]);
  expect(screen.queryByRole("combobox", { name: "Engine-Befehl" })).toBeNull();
  expect(screen.queryByText("Letzte Antwort")).toBeNull();
  expect(screen.queryByText(/Engine (verbunden|offline|nicht verbunden)/)).toBeNull();
});

it("places playback in the viewer and composition settings in the inspector column", () => {
  renderEditor();
  const viewer = screen.getByRole("region", { name: "Kompositionsvorschau" });
  expect(within(viewer).getByRole("toolbar", { name: "Wiedergabe und Vorschau" })).toBeTruthy();
  expect(within(viewer).getByRole("button", { name: "Vorschauoptionen" })).toBeTruthy();
  const settings = screen.getByRole("region", { name: "Kompositionseinstellungen" });
  expect(within(settings).queryByRole("toolbar")).toBeNull();
  expect(viewer.contains(settings)).toBe(false);
});

it("returns focus to the header action after dismissing composition setup", async () => {
  const user = userEvent.setup();
  renderEditor();
  const trigger = within(screen.getByRole("banner")).getByRole("button", { name: "Komposition" });
  await user.click(trigger);
  expect(screen.getByRole("dialog", { name: "Neue Komposition" })).toBeTruthy();
  await user.keyboard("{Escape}");
  await waitFor(() => expect(screen.queryByRole("dialog", { name: "Neue Komposition" })).toBeNull());
  await waitFor(() => expect(document.activeElement).toBe(trigger));
});

it("returns focus to workspace search after dismissing setup opened from the palette", async () => {
  const user = userEvent.setup();
  renderEditor();
  const search = screen.getByRole("button", { name: "Befehle suchen …" });
  await user.click(search);
  const palette = await screen.findByRole("dialog", { name: "Befehlszentrale" });
  await user.type(within(palette).getByRole("combobox"), "Neue Komposition");
  await user.keyboard("{Enter}");
  expect(await screen.findByRole("dialog", { name: "Neue Komposition" })).toBeTruthy();
  await user.keyboard("{Escape}");
  await waitFor(() => expect(screen.queryByRole("dialog", { name: "Neue Komposition" })).toBeNull());
  await waitFor(() => expect(document.activeElement).toBe(search));
});
