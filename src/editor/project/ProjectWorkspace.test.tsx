import { focusProjectSearch } from "./lib/project-search-event";
import { fireEvent, act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ProjectWorkspace } from "./ProjectWorkspace";

const project = { path: null, dirty: false, time: 0, selectedLayers: [], items: [
  { id: 1, name: "Precomps", type: "Folder", parent: null },
  { id: 2, name: "Lower Third", type: "Composition", parent: 1, size: [640, 360] as [number, number], frameRate: 30 },
  { id: 3, name: "Intro", type: "Composition", parent: null },
] };

it("opens folders, previews item details and opens compositions with Enter", async () => {
  const user = userEvent.setup();
  const execute = vi.fn().mockResolvedValue(true);
  render(<QueryClientProvider client={new QueryClient()}><ProjectWorkspace project={project} active busy={false} execute={execute} /></QueryClientProvider>);
  expect(screen.queryByRole("button", { name: /Lower Third/ })).toBeNull();
  await user.click(screen.getByRole("button", { name: /Unterkompositionen/ }));
  const item = screen.getByRole("button", { name: /Lower Third/ });
  await user.click(item);
  expect(screen.getByText("Komposition · 640 × 360 · 30 fps")).toBeTruthy();
  expect(execute).not.toHaveBeenCalled();
  fireEvent.keyDown(item, { key: "Enter" });
  expect(execute).toHaveBeenCalledExactlyOnceWith("comp.open", { comp: 2 });
});

it("finds compositions inside collapsed folders and supports double click", async () => {
  const user = userEvent.setup();
  const execute = vi.fn().mockResolvedValue(true);
  render(<QueryClientProvider client={new QueryClient()}><ProjectWorkspace project={project} active busy={false} execute={execute} /></QueryClientProvider>);
  await user.type(screen.getByRole("searchbox", { name: "Projekt durchsuchen" }), "lower");
  expect(screen.queryByRole("button", { name: /Intro/ })).toBeNull();
  await user.dblClick(screen.getByRole("button", { name: /Lower Third/ }));
  expect(execute).toHaveBeenCalledWith("comp.open", { comp: 2 });
});

it("imports and creates compositions from the footer without duplicate search, layer creation or export controls", async () => {
  const user = userEvent.setup();
  const execute = vi.fn().mockResolvedValue(true);
  const onCreate = vi.fn();
  render(<QueryClientProvider client={new QueryClient()}><ProjectWorkspace project={project} active busy={false} execute={execute} onCreate={onCreate} /></QueryClientProvider>);
  await user.click(screen.getByRole("button", { name: "Importieren …" }));
  expect(execute).toHaveBeenCalledExactlyOnceWith("file.import");
  await user.click(screen.getByRole("button", { name: "Komposition" }));
  expect(onCreate).toHaveBeenCalledOnce();
  expect(screen.getAllByRole("searchbox")).toHaveLength(1);
  expect(screen.queryByRole("tab", { name: "Dateien & Ebenen" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Komposition exportieren" })).toBeNull();
  expect(screen.queryByRole("textbox", { name: "Neuer Text" })).toBeNull();
});

it("keeps search and local selection available while mutations are busy", async () => {
  const user = userEvent.setup();
  const execute = vi.fn();
  render(<QueryClientProvider client={new QueryClient()}><ProjectWorkspace project={project} active busy execute={execute} /></QueryClientProvider>);
  const search = screen.getByRole("searchbox", { name: "Projekt durchsuchen" });
  await user.type(search, "Intro");
  await user.dblClick(screen.getByRole("button", { name: /Intro/ }));
  expect(search).toHaveProperty("value", "Intro");
  expect(execute).not.toHaveBeenCalled();
  expect(screen.getByRole("button", { name: "Importieren …" })).toHaveProperty("disabled", true);
});

it("focuses and selects the project search with the find command", async () => {
  render(<QueryClientProvider client={new QueryClient()}><ProjectWorkspace project={project} active busy={false} execute={vi.fn()} /></QueryClientProvider>);
  act(() => focusProjectSearch());
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("searchbox", { name: "Projekt durchsuchen" })));
});

it("distinguishes loading, empty projects and searches without matches", async () => {
  const user = userEvent.setup();
  const client = new QueryClient();
  const { rerender } = render(<QueryClientProvider client={client}><ProjectWorkspace project={null} active busy={false} execute={vi.fn()} /></QueryClientProvider>);
  expect(screen.getByRole("status").textContent).toBe("Projekt wird geladen …");
  rerender(<QueryClientProvider client={client}><ProjectWorkspace project={null} unavailable active busy={false} execute={vi.fn()} /></QueryClientProvider>);
  expect(screen.getByRole("status").textContent).toBe("Projekt nicht verfügbar.");
  rerender(<QueryClientProvider client={client}><ProjectWorkspace project={{ ...project, items: [] }} active busy={false} execute={vi.fn()} /></QueryClientProvider>);
  await user.type(screen.getByRole("searchbox", { name: "Projekt durchsuchen" }), "x");
  expect(screen.getByText("Keine Projektelemente.")).toBeTruthy();
  expect(screen.queryByText("Keine Treffer.")).toBeNull();
  rerender(<QueryClientProvider client={client}><ProjectWorkspace project={project} active busy={false} execute={vi.fn()} /></QueryClientProvider>);
  expect(screen.getByText("Keine Treffer.")).toBeTruthy();
  expect(screen.queryByText("Keine Projektelemente.")).toBeNull();
});

it("compares direct usage counts in media rows and refreshes them with the project snapshot", () => {
  const client = new QueryClient();
  const items = [
    { id: 1, name: "Assets", type: "Folder", usageCount: 9 },
    { id: 2, name: "Logo.png", type: "Footage", usageCount: 3 },
    { id: 3, name: "Unused.png", type: "Footage", usageCount: 0 },
    { id: 4, name: "Unknown.png", type: "Footage" },
    { id: 5, name: "Nested", type: "Composition", usageCount: 2 },
  ];
  const view = (media: typeof items) => <QueryClientProvider client={client}><ProjectWorkspace project={{ ...project, items: media }} active busy={false} execute={vi.fn()} /></QueryClientProvider>;
  const { rerender } = render(view(items));
  const logo = screen.getByRole("button", { name: /Logo.png/ });
  expect(within(logo).getByLabelText("3 direkte Ebenenverwendungen").textContent).toBe("3×");
  expect(within(screen.getByRole("button", { name: /Unused.png/ })).getByLabelText("0 direkte Ebenenverwendungen").textContent).toBe("0×");
  expect(within(screen.getByRole("button", { name: /Nested/ })).getByLabelText("2 direkte Ebenenverwendungen")).toBeTruthy();
  for (const name of [/Assets/, /Unknown.png/]) {
    expect(within(screen.getByRole("button", { name })).queryByLabelText(/direkte Ebenenverwendungen/)).toBeNull();
  }
  fireEvent.click(screen.getByRole("button", { name: /Unused.png/ }));
  expect(screen.queryByRole("button", { name: "Verwendet in …" })).toBeNull();
  fireEvent.click(logo);
  expect(screen.getByRole("button", { name: "Verwendet in …" })).toBeTruthy();
  rerender(view(items.map((item) => item.id === 2 ? { ...item, usageCount: 1 } : item)));
  expect(within(logo).getByLabelText("1 direkte Ebenenverwendung").textContent).toBe("1×");
  expect(within(logo).queryByLabelText("3 direkte Ebenenverwendungen")).toBeNull();
});

it("shows the actions of the selected composition once after switching between compositions", () => {
  const items = [1, 2, 3].map(id => ({ id, name: `Szene ${id}`, type: "Composition", usageCount: 1 }));
  render(<QueryClientProvider client={new QueryClient()}><ProjectWorkspace project={{ ...project, items }} active busy={false} execute={vi.fn()} /></QueryClientProvider>);
  for (const { name } of [...items, ...items]) fireEvent.click(screen.getByRole("button", { name: new RegExp(name) }));
  for (const name of ["Verwendet in …", "Proxy"]) expect(screen.getAllByRole("button", { name })).toHaveLength(1);
});

it("previews a visible match, clears hidden detail actions and restores the prior selection", () => {
  const execute = vi.fn();
  render(<QueryClientProvider client={new QueryClient()}><ProjectWorkspace project={project} active busy={false} execute={execute} /></QueryClientProvider>);
  fireEvent.click(screen.getByRole("button", { name: /Unterkompositionen/ }));
  fireEvent.click(screen.getByRole("button", { name: /Intro/ }));
  const search = screen.getByRole("searchbox", { name: "Projekt durchsuchen" });
  fireEvent.change(search, { target: { value: "third lower" } });
  expect(screen.getByRole("button", { name: /Lower Third/ }).getAttribute("aria-pressed")).toBe("true");
  expect(screen.getByText("Komposition · 640 × 360 · 30 fps")).toBeTruthy();
  fireEvent.change(search, { target: { value: "missing" } });
  expect(screen.queryByText("Intro")).toBeNull();
  expect(screen.queryByText("Lower Third")).toBeNull();
  fireEvent.change(search, { target: { value: "" } });
  expect(screen.getByRole("button", { name: /Intro/ }).getAttribute("aria-pressed")).toBe("true");
  expect(execute).not.toHaveBeenCalled();
});

it("distinguishes duplicate names by folder and reveals the selected match with keyboard focus", async () => {
  const user = userEvent.setup();
  const execute = vi.fn().mockResolvedValue(true);
  const items = [
    { id: 1, name: "Medien", type: "Folder" },
    { id: 2, name: "Deutsch", type: "Folder", parent: 1 },
    { id: 3, name: "Englisch", type: "Folder", parent: 1 },
    { id: 4, name: "Titel", type: "Composition", parent: 2 },
    { id: 5, name: "Titel", type: "Composition", parent: 3 },
    { id: 6, name: "Musik", type: "Folder" },
    { id: 7, name: "Mix", type: "Footage", parent: 6 },
    { id: 8, name: "Titel", type: "Footage" },
  ];
  render(<QueryClientProvider client={new QueryClient()}><ProjectWorkspace project={{ ...project, items }} active busy={false} execute={execute} /></QueryClientProvider>);
  const search = screen.getByRole("searchbox");
  await user.click(screen.getByRole("button", { name: "Musik" }));
  await user.type(search, "Titel");
  expect(screen.getByRole("button", { name: /Titel.*Medien \/ Deutsch/ })).toBeTruthy();
  expect(screen.getByRole("button", { name: /Titel.*Projektwurzel/ })).toBeTruthy();
  await user.click(screen.getByRole("button", { name: /Titel.*Medien \/ Englisch/ }));
  screen.getByRole("button", { name: "Im Projekt zeigen" }).focus();
  await user.keyboard("{Enter}");
  expect(search).toHaveProperty("value", "");
  expect(screen.getByRole("button", { name: "Medien", expanded: true })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Englisch", expanded: true })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Deutsch", expanded: false })).toBeTruthy();
  expect(screen.getByRole("button", { name: /Mix/ })).toBeTruthy();
  expect(document.activeElement).toBe(screen.getByRole("button", { name: /Titel/, pressed: true }));
  await user.keyboard("{Enter}");
  expect(execute).toHaveBeenCalledExactlyOnceWith("comp.open", { comp: 5 });
});

it("reveals a matching folder and its contents while the engine is busy", async () => {
  const user = userEvent.setup();
  const execute = vi.fn();
  render(<QueryClientProvider client={new QueryClient()}><ProjectWorkspace project={project} active busy execute={execute} /></QueryClientProvider>);
  await user.type(screen.getByRole("searchbox"), "Precomps");
  const folder = screen.getByRole("button", { name: /Unterkompositionen.*Projektwurzel/ });
  await user.click(folder);
  expect(folder.hasAttribute("aria-expanded")).toBe(false);
  await user.click(screen.getByRole("button", { name: "Im Projekt zeigen" }));
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Unterkompositionen", expanded: true }));
  expect(screen.getByRole("button", { name: /Lower Third/ })).toBeTruthy();
  expect(execute).not.toHaveBeenCalled();
});

it("updates the path after moving an item and keeps unreachable search results selectable", () => {
  const client = new QueryClient();
  const view = (parent: number) => <QueryClientProvider client={client}><ProjectWorkspace active busy={false} execute={vi.fn()}
    project={{ ...project, items: [{ id: 1, name: "Medien", type: "Folder" }, { id: 2, name: "Logo", type: "Footage", parent }] }} /></QueryClientProvider>;
  const { rerender } = render(view(1));
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "Logo" } });
  expect(screen.getByRole("button", { name: /Logo.*Medien/ })).toBeTruthy();
  rerender(view(42));
  expect(screen.getByRole("button", { name: /Logo.*Ordner unbekannt/, pressed: true })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Im Projekt zeigen" })).toBeNull();
});

it("browses media with arrows without toggling folders or opening compositions and returns to the search", async () => {
  const user = userEvent.setup();
  const execute = vi.fn();
  render(<QueryClientProvider client={new QueryClient()}><ProjectWorkspace project={project} active busy={false} execute={execute} /></QueryClientProvider>);
  const search = screen.getByRole("searchbox");
  await user.click(search);
  await user.keyboard("{ArrowDown}");
  const folder = screen.getByRole("button", { name: "Unterkompositionen", expanded: false, pressed: true });
  expect(document.activeElement).toBe(folder);
  await user.keyboard("{End}{ArrowDown}");
  expect(document.activeElement).toBe(screen.getByRole("button", { name: /Intro/, pressed: true }));
  await user.keyboard("{Home}");
  expect(document.activeElement).toBe(folder);
  await user.keyboard("{Escape}");
  expect(document.activeElement).toBe(search);
  await user.type(search, "third");
  for (const modifier of ["shiftKey", "metaKey", "ctrlKey", "altKey", "isComposing"]) {
    expect(fireEvent.keyDown(search, { key: "ArrowDown", [modifier]: true })).toBe(true);
  }
  await user.keyboard("{ArrowUp}");
  expect(document.activeElement).toBe(screen.getByRole("button", { name: /Lower Third/, pressed: true }));
  await user.keyboard("{Escape}");
  expect(document.activeElement).toBe(search);
  expect(search).toHaveProperty("value", "third");
  await user.type(search, "xyz");
  expect(fireEvent.keyDown(search, { key: "ArrowDown" })).toBe(true);
  expect(execute).not.toHaveBeenCalled();
});

it("navigates beyond the mounted media rows and returns from a single search hit to its position", async ({ onTestFinished }) => {
  // Supply the two layout measurements missing from JSDOM. The real virtualizer handles the list.
  const viewportHeight = vi.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(168);
  const rowHeight = vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(28);
  onTestFinished(() => {
    viewportHeight.mockRestore();
    rowHeight.mockRestore();
  });
  const items = Array.from({ length: 500 }, (_, i) => ({
    id: i + 1, name: `Clip ${i + 1}`, type: "Footage", usageCount: 0,
  }));
  const user = userEvent.setup();
  render(<QueryClientProvider client={new QueryClient()}><ProjectWorkspace active busy={false} execute={vi.fn()}
    project={{ ...project, items }} /></QueryClientProvider>);
  const list = within(screen.getByRole("list", { name: "Projektelemente" }));
  expect(list.getAllByRole("listitem").length).toBeLessThan(30);
  expect(list.queryByRole("button", { name: /Clip 500/ })).toBeNull();
  const search = screen.getByRole("searchbox");
  await user.click(search);
  await user.keyboard("{ArrowUp}");
  expect(document.activeElement).toBe(list.getByRole("button", { name: /Clip 500/, pressed: true }));
  expect(document.activeElement?.parentElement?.getAttribute("aria-posinset")).toBe("500");
  await user.keyboard("{ArrowUp}{Home}");
  expect(document.activeElement).toBe(list.getByText("Clip 1").closest("button"));
  await user.keyboard("{Escape}");
  expect(document.activeElement).toBe(search);
  await user.type(search, "Clip 499");
  expect(list.getAllByRole("listitem")).toHaveLength(1);
  await user.click(screen.getByRole("button", { name: "Im Projekt zeigen" }));
  expect(document.activeElement).toBe(list.getByRole("button", { name: /Clip 499/, pressed: true }));
  expect(document.activeElement?.parentElement?.getAttribute("aria-setsize")).toBe("500");
  expect(list.getAllByRole("button").filter(button => button.tabIndex === 0)).toEqual([document.activeElement]);
});

it("opens, enters and leaves nested folders with plain arrow keys", async () => {
  const user = userEvent.setup();
  const execute = vi.fn();
  const items = [
    { id: 1, name: "Medien", type: "Folder" },
    { id: 2, name: "Deutsch", type: "Folder", parent: 1 },
    { id: 3, name: "Titel", type: "Composition", parent: 2, usageCount: 2 },
    { id: 4, name: "Ende", type: "Composition" },
  ];
  render(<QueryClientProvider client={new QueryClient()}><ProjectWorkspace active busy execute={execute} project={{ ...project, items }} /></QueryClientProvider>);
  const search = screen.getByRole("searchbox");
  await user.click(search);
  await user.keyboard("{ArrowDown}{ArrowRight}");
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Medien", expanded: true }));
  await user.keyboard("{ArrowRight}{ArrowRight}{ArrowRight}");
  const clip = screen.getByRole("button", { name: "Titel" });
  expect(clip.getAttribute("aria-description")).toBe("2 direkte Ebenenverwendungen");
  expect(document.activeElement).toBe(clip);
  await user.keyboard("{ArrowRight}{ArrowLeft}{ArrowLeft}");
  const child = screen.getByRole("button", { name: "Deutsch", expanded: false });
  expect(document.activeElement).toBe(child);
  expect(screen.queryByRole("button", { name: "Titel" })).toBeNull();
  await user.keyboard("{ArrowLeft}{ArrowLeft}{ArrowLeft}");
  const root = screen.getByRole("button", { name: "Medien", expanded: false });
  expect(document.activeElement).toBe(root);
  for (const modifier of ["shiftKey", "metaKey", "ctrlKey", "altKey", "isComposing"]) {
    expect(fireEvent.keyDown(root, { key: "ArrowRight", [modifier]: true })).toBe(true);
  }
  await user.keyboard("{Escape}");
  await user.type(search, "Titel");
  await user.keyboard("{ArrowDown}");
  const match = screen.getByRole("button", { name: "Titel · Medien / Deutsch" });
  expect(document.activeElement).toBe(match);
  expect(fireEvent.keyDown(match, { key: "ArrowLeft" })).toBe(true);
  expect(execute).not.toHaveBeenCalled();
});

it("marks items whose proxy is in use and those that fall back to the original", () => {
  const items = [
    { id: 5, name: "clip.mov", type: "Video", parent: null, proxy: { enabled: true } },
    { id: 6, name: "still.png", type: "Image", parent: null, proxy: { enabled: false } },
  ];
  render(<QueryClientProvider client={new QueryClient()}><ProjectWorkspace project={{ ...project, items }} active busy={false} execute={vi.fn()} /></QueryClientProvider>);
  expect(screen.getByRole("button", { name: "clip.mov" }).getAttribute("aria-description")).toContain("Proxy aktiv");
  expect(screen.getByRole("button", { name: "still.png" }).getAttribute("aria-description")).toContain("Original aktiv");
});
