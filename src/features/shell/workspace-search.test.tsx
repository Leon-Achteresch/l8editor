import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { ProjectMenuContext } from "./lib/project-menu-context";
import { AppShell } from "./app-shell";
import { WorkspaceSearch } from "./workspace-search";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";

it("filters shared commands by category and query and prevents disabled execution", async () => {
  const user = userEvent.setup();
  const undo = vi.fn(); const redo = vi.fn(); const close = vi.fn();
  render(<ProjectMenuContext value={[
    { id: "edit.undo", label: "Rückgängig", group: "Bearbeiten", hint: "Ctrl+Z", onSelect: undo },
    { id: "edit.redo", label: "Wiederholen", group: "Bearbeiten", disabled: true, reason: "Nichts zu wiederholen", onSelect: redo },
    { id: "layer.newText", label: "Textebene", group: "Ebene", onSelect: vi.fn() },
  ]}><WorkspaceSearch open onOpenChange={close} /></ProjectMenuContext>);
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("combobox")));
  screen.getByRole("button", { name: "Bearbeiten" }).focus();
  await user.keyboard("{Enter}");
  expect(undo).not.toHaveBeenCalled();
  expect(screen.queryByRole("option", { name: /Textebene/ })).toBeNull();
  await user.click(screen.getByRole("option", { name: /Wiederholen/ }));
  expect(redo).not.toHaveBeenCalled(); expect(close).not.toHaveBeenCalled();
  await user.type(screen.getByRole("combobox"), "Rückgängig");
  await user.keyboard("{Enter}");
  expect(undo).toHaveBeenCalledOnce(); expect(close).toHaveBeenCalledWith(false);
});

it("reserves Ctrl+K for composition settings and restores focus when dismissing", async () => {
  const user = userEvent.setup();
  render(<AppShell>Editor</AppShell>);
  const trigger = screen.getByRole("button", { name: "Befehle suchen …" });
  trigger.focus();
  await user.keyboard("{Control>}k{/Control}");
  expect(screen.queryByRole("dialog")).toBeNull();
  await user.keyboard("{Control>}{Shift>}p{/Shift}{/Control}");
  const input = await screen.findByRole("combobox");
  await waitFor(() => expect(document.activeElement).toBe(input));
  await user.keyboard("{Shift>}{Tab}{/Shift}");
  expect(screen.getByRole("dialog", { name: "Befehlszentrale" }).contains(document.activeElement)).toBe(true);
  await user.keyboard("{Escape}");
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(document.activeElement).toBe(trigger);
});

it("loads current commands when reopening after updates while closed", async () => {
  const run = vi.fn();
  const { rerender } = render(<ProjectMenuContext value={[]}><WorkspaceSearch open={false} onOpenChange={vi.fn()} /></ProjectMenuContext>);
  rerender(<ProjectMenuContext value={[
    { id: "layer.newText", label: "Neue Textebene", group: "Ebene", onSelect: run },
  ]}><WorkspaceSearch open onOpenChange={vi.fn()} /></ProjectMenuContext>);
  await userEvent.click(await screen.findByRole("option", { name: /Neue Textebene/ }));
  expect(run).toHaveBeenCalledOnce();
});

it("cycles scopes with Tab, counts matches per scope and widens an empty scope", async () => {
  const user = userEvent.setup();
  render(<ProjectMenuContext value={[
    { id: "edit.undo", label: "Rückgängig", group: "Bearbeiten", onSelect: vi.fn() },
    { id: "layer.newText", label: "Textebene", group: "Ebene", onSelect: vi.fn() },
  ]}><WorkspaceSearch open onOpenChange={vi.fn()} /></ProjectMenuContext>);
  const input = await screen.findByRole("combobox");
  await waitFor(() => expect(document.activeElement).toBe(input));
  const scopes = within(screen.getByRole("group", { name: "Befehlskategorien" }));
  const pressed = () => scopes.getAllByRole("button").find((button) => button.getAttribute("aria-pressed") === "true")?.textContent;
  expect(pressed()).toMatch(/^Alle/);
  expect(scopes.getByRole("button", { name: "Bearbeiten" }).textContent).toBe("Bearbeiten1");
  await user.keyboard("{Tab}");
  expect(pressed()).toBe("Bearbeiten1");
  expect(document.activeElement).toBe(input);
  expect(screen.queryByRole("option", { name: /Textebene/ })).toBeNull();
  await user.keyboard("{Shift>}{Tab}{/Shift}");
  expect(pressed()).toMatch(/^Alle/);
  await user.click(scopes.getByRole("button", { name: "Ebene" }));
  expect(screen.queryByRole("option", { name: /Rückgängig/ })).toBeNull();
  await user.keyboard("{Backspace}");
  expect(pressed()).toMatch(/^Alle/);
  await user.click(scopes.getByRole("button", { name: "Ebene" }));
  await user.type(input, "Rück");
  expect(screen.getByText("Keine passenden Befehle gefunden.")).toBeTruthy();
  expect(scopes.getByRole("button", { name: "Bearbeiten" }).textContent).toBe("Bearbeiten1");
  await user.click(screen.getByRole("button", { name: "In allen Bereichen suchen" }));
  expect(screen.getByRole("option", { name: /^Rückgängig$/ })).toBeTruthy();
});


it.each(["repeat", "isComposing"])("ignores %s events while the command centre is open", async (flag) => {
  const close = vi.fn();
  render(<WorkspaceSearch open onOpenChange={close} />);
  const input = await screen.findByRole("combobox");
  fireEvent.keyDown(input, { key: "p", ctrlKey: true, shiftKey: true, [flag]: true });
  expect(close).not.toHaveBeenCalled();
});

it("does not open a second modal over composition settings", async () => {
  render(<AppShell><Dialog defaultOpen><DialogContent aria-describedby={undefined}><DialogTitle>Kompositionseinstellungen</DialogTitle></DialogContent></Dialog></AppShell>);
  const dialog = await screen.findByRole("dialog", { name: "Kompositionseinstellungen" });
  fireEvent.keyDown(dialog, { key: "p", ctrlKey: true, shiftKey: true });
  expect(screen.queryByRole("dialog", { name: "Befehlszentrale" })).toBeNull();
  expect(screen.getByRole("dialog", { name: "Kompositionseinstellungen" })).toBeTruthy();
});
