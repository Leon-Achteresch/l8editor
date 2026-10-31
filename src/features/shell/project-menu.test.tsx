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

it("opens the logo menu, creates a composition and dismisses after selection", async () => {
  const execute = vi.fn();
  render(<AppShell><MenuEditor execute={execute} /></AppShell>);
  await userEvent.click(screen.getByRole("button", { name: "Projektmenü" }));
  await userEvent.click(screen.getByRole("menuitem", { name: "Neue Komposition" }));
  expect(execute).toHaveBeenCalledWith("comp.new", expect.objectContaining({ width: 1280, height: 720 }));
  await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
});

it("requests a path for an unsaved project and saves an existing path directly", async () => {
  const execute = vi.fn();
  const onRequest = vi.fn();
  const { rerender } = render(<AppShell><MenuEditor execute={execute} onRequest={onRequest} /></AppShell>);
  await userEvent.click(screen.getByRole("button", { name: "Projektmenü" }));
  await userEvent.click(screen.getByRole("menuitem", { name: /^Speichern$/ }));
  expect(onRequest).toHaveBeenCalledWith(expect.objectContaining({ command: "file.save" }));
  rerender(<AppShell><MenuEditor execute={execute} path="/project.ecproj" /></AppShell>);
  await userEvent.click(screen.getByRole("button", { name: "Projektmenü" }));
  await userEvent.click(screen.getByRole("menuitem", { name: /^Speichern$/ }));
  expect(execute).toHaveBeenCalledWith("file.save");
});

it("disables export without a composition and removes actions when leaving the editor", async () => {
  const { rerender } = render(<AppShell><MenuEditor execute={vi.fn()} active={false} /></AppShell>);
  await userEvent.click(screen.getByRole("button", { name: "Projektmenü" }));
  expect(screen.getByRole("menuitem", { name: "Export …" }).getAttribute("aria-disabled")).toBe("true");
  await userEvent.keyboard("{Escape}");
  rerender(<AppShell>Andere Seite</AppShell>);
  await userEvent.click(screen.getByRole("button", { name: "Projektmenü" }));
  expect(screen.queryByRole("menuitem", { name: /^Speichern$/ })).toBeNull();
});
