import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { EditorToolbar } from "@/editor/shell/EditorToolbar";
import { AppShell } from "./app-shell";

it("places project actions in the app header and removes them when the editor unmounts", async () => {
  const onExport = vi.fn();
  const { rerender } = render(<AppShell><EditorToolbar name="Testprojekt" busy={false} active canUndo canRedo
    onUndo={vi.fn()} onRedo={vi.fn()} onExport={onExport} /></AppShell>);
  const header = screen.getByRole("banner");
  expect(within(header).getByText("Testprojekt")).toBeTruthy();
  expect(within(header).getByRole("status").textContent).toBe("Bereit");
  expect(within(screen.getByRole("main")).queryByRole("group", { name: "Projektaktionen" })).toBeNull();
  expect(within(header).getByRole("button", { name: "Befehle suchen …" })).toBeTruthy();
  expect(within(header).queryByRole("button", { name: "Komposition" })).toBeNull();
  await userEvent.click(within(header).getByRole("button", { name: "Export" }));
  expect(onExport).toHaveBeenCalledOnce();
  rerender(<AppShell>Andere Seite</AppShell>);
  expect(within(header).queryByRole("group", { name: "Projektaktionen" })).toBeNull();
});

it("names the save control by its visible state and never reports saved without an engine", () => {
  const execute = vi.fn().mockResolvedValue(true);
  const { rerender } = render(<AppShell><EditorToolbar name="Testprojekt" busy={false} active dirty canUndo canRedo execute={execute}
    onUndo={vi.fn()} onRedo={vi.fn()} onExport={vi.fn()} /></AppShell>);
  expect(screen.getByRole("button", { name: "Speichern" })).toHaveProperty("disabled", false);
  rerender(<AppShell><EditorToolbar name="Testprojekt" busy={false} active canUndo canRedo execute={execute}
    onUndo={vi.fn()} onRedo={vi.fn()} onExport={vi.fn()} /></AppShell>);
  expect(screen.getByRole("button", { name: "Gespeichert" })).toHaveProperty("disabled", true);
  rerender(<AppShell><EditorToolbar name="Testprojekt" busy={false} connected={false} active canUndo canRedo execute={execute}
    onUndo={vi.fn()} onRedo={vi.fn()} onExport={vi.fn()} /></AppShell>);
  expect(screen.queryByRole("button", { name: "Gespeichert" })).toBeNull();
  expect(screen.getByRole("button", { name: "Speichern" })).toHaveProperty("disabled", true);
});
