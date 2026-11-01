import { ProjectMenu } from "./project-menu";
import { ProjectMenuContext } from "./lib/project-menu-context";
import { editorCommandActions } from "@/editor/lib/editor-command-actions";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import type { ProjectMenuOptions } from "@/editor/types/project-menu";
import { AppShell } from "./app-shell";
import { useProjectMenu } from "@/editor/hooks/use-project-menu";

const onShortcuts = vi.fn();

function MenuEditor({ execute, path = null, busy = false, active = true, onRequest = vi.fn() }: Pick<ProjectMenuOptions, "execute"> & Partial<Omit<ProjectMenuOptions, "execute">>) {
  useProjectMenu({ busy, active, path, execute, onRequest, onShortcuts });
  return null;
}

it("opens the logo menu, requests composition setup and dismisses after selection", async () => {
  const execute = vi.fn();
  const onRequest = vi.fn();
  render(<AppShell><MenuEditor execute={execute} onRequest={onRequest} /></AppShell>);
  await userEvent.click(screen.getByRole("button", { name: "L8-Menü" }));
  await userEvent.click(screen.getByRole("tab", { name: "Komposition" }));
  await userEvent.click(screen.getByRole("button", { name: "Neue Komposition" }));
  await waitFor(() => expect(onRequest).toHaveBeenCalledWith(expect.objectContaining({ command: "comp.new" })));
  expect(execute).not.toHaveBeenCalled();
  await waitFor(() => expect(screen.queryByRole("dialog", { name: "L8-Menü" })).toBeNull());
});

it("requests a path for an unsaved project and saves an existing path directly", async () => {
  const execute = vi.fn();
  const onRequest = vi.fn();
  const { rerender } = render(<AppShell><MenuEditor execute={execute} onRequest={onRequest} /></AppShell>);
  await userEvent.click(screen.getByRole("button", { name: "L8-Menü" }));
  await userEvent.click(screen.getByRole("button", { name: /^Speichern$/ }));
  await waitFor(() => expect(onRequest).toHaveBeenCalledWith(expect.objectContaining({ command: "file.save" })));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  rerender(<AppShell><MenuEditor execute={execute} path="/project.ecproj" /></AppShell>);
  await userEvent.click(screen.getByRole("button", { name: "L8-Menü" }));
  await userEvent.click(screen.getByRole("button", { name: /^Speichern$/ }));
  await waitFor(() => expect(execute).toHaveBeenCalledWith("file.save"));
});

it("disables export without a composition and removes actions when leaving the editor", async () => {
  const { rerender } = render(<AppShell><MenuEditor execute={vi.fn()} active={false} /></AppShell>);
  await userEvent.click(screen.getByRole("button", { name: "L8-Menü" }));
  await userEvent.click(screen.getByRole("tab", { name: "Komposition" }));
  expect(screen.getByRole("button", { name: "Export …" }).hasAttribute("disabled")).toBe(true);
  await userEvent.keyboard("{Escape}");
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  rerender(<AppShell>Andere Seite</AppShell>);
  await userEvent.click(screen.getByRole("button", { name: "L8-Menü" }));
  expect(screen.queryByRole("button", { name: /^Speichern$/ })).toBeNull();
});

it("offers all nine categories, disables unavailable engine actions and opens the command center", async () => {
  const user = userEvent.setup();
  const onSearch = vi.fn(); const onCommand = vi.fn();
  const undo = { id: "edit.undo", label: "Rückgängig", params: "{}", enabled: true, why: null };
  const redo = { ...undo, id: "edit.redo", label: "Wiederholen", enabled: false, why: "Nichts zu wiederholen" };
  render(<ProjectMenuContext value={editorCommandActions([undo, redo], [], false, onCommand)}><ProjectMenu onSearch={onSearch} /></ProjectMenuContext>);
  await user.click(screen.getByRole("button", { name: "L8-Menü" }));
  expect(screen.getAllByRole("tab")).toHaveLength(9);
  await user.click(screen.getByRole("tab", { name: "Bearbeiten" }));
  expect(screen.getByRole("button", { name: "Wiederholen" }).hasAttribute("disabled")).toBe(true);
  await user.click(screen.getByRole("button", { name: "Rückgängig" }));
  await waitFor(() => expect(onCommand).toHaveBeenCalledExactlyOnceWith(undo));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  await user.click(screen.getByRole("button", { name: "L8-Menü" }));
  await user.click(screen.getByRole("button", { name: "Alle Befehle" }));
  await waitFor(() => expect(onSearch).toHaveBeenCalledOnce());
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});

it("moves focus to the chosen panel after the menu releases its focus trap", async () => {
  const user = userEvent.setup();
  render(<AppShell><MenuEditor execute={vi.fn()} /><section className="timeline-workspace" aria-label="Timelineinhalt">Timeline</section></AppShell>);
  await user.click(screen.getByRole("button", { name: "L8-Menü" }));
  await user.click(screen.getByRole("tab", { name: "Fenster" }));
  await user.click(screen.getByRole("button", { name: "Timeline" }));
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("region", { name: "Timelineinhalt" })));
});
