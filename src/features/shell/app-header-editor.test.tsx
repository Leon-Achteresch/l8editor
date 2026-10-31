import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { EditorToolbar } from "@/editor/editor-toolbar";
import { AppShell } from "./app-shell";

it("places project actions in the app header and removes them when the editor unmounts", async () => {
  const onCreate = vi.fn();
  const { rerender } = render(<AppShell><EditorToolbar name="Testprojekt" busy={false} active canUndo canRedo
    onCreate={onCreate} onDemo={vi.fn()} onUndo={vi.fn()} onRedo={vi.fn()} onExport={vi.fn()} /></AppShell>);
  const header = screen.getByRole("banner");
  expect(within(header).getByText("Testprojekt")).toBeTruthy();
  expect(within(screen.getByRole("main")).queryByRole("group", { name: "Projektaktionen" })).toBeNull();
  expect(within(header).getByRole("button", { name: "Arbeitsbereich durchsuchen …" })).toBeTruthy();
  await userEvent.click(within(header).getByRole("button", { name: "Komposition" }));
  expect(onCreate).toHaveBeenCalledOnce();
  rerender(<AppShell>Andere Seite</AppShell>);
  expect(within(header).queryByRole("group", { name: "Projektaktionen" })).toBeNull();
});
