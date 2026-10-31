import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { EditorMenubar } from "./EditorMenubar";

it("dispatches enabled engine menu commands and keeps unavailable actions disabled", async () => {
  const user = userEvent.setup();
  const onCommand = vi.fn();
  const undo = { id: "edit.undo", label: "Undo", params: "{}", enabled: true, why: null };
  const redo = { id: "edit.redo", label: "Redo", params: "{}", enabled: false, why: "Nothing to redo" };
  render(<EditorMenubar commands={[undo, redo]} busy={false} onCommand={onCommand} />);
  await user.click(screen.getByRole("menuitem", { name: "Bearbeiten" }));
  expect(screen.getByRole("menuitem", { name: "Redo" }).getAttribute("aria-disabled")).toBe("true");
  await user.click(screen.getByRole("menuitem", { name: "Undo" }));
  expect(onCommand).toHaveBeenCalledExactlyOnceWith(undo);
});

it("opens the shared shortcut search from Help", async () => {
  const user = userEvent.setup();
  const onShortcuts = vi.fn();
  render(<EditorMenubar commands={[]} busy={false} onCommand={vi.fn()} onShortcuts={onShortcuts} />);
  await user.click(screen.getByRole("menuitem", { name: "Hilfe" }));
  await user.click(screen.getByRole("menuitem", { name: "Tastaturbefehle" }));
  expect(onShortcuts).toHaveBeenCalledOnce();
});
