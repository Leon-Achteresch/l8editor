import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { CommandPalette } from "../command-palette";

it("retains default local filtering and closes after a normal command selection", async () => {
  const selected = vi.fn(), changed = vi.fn();
  render(<CommandPalette open onOpenChange={changed} items={[{ id: "save", label: "Save", onSelect: selected }, { id: "open", label: "Open", onSelect: vi.fn() }]} />);
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "Save" } });
  expect(screen.queryByRole("option", { name: "Open" })).toBeNull();
  await userEvent.click(screen.getByRole("option", { name: "Save" }));
  expect(selected).toHaveBeenCalledOnce(); expect(changed).toHaveBeenCalledWith(false);
});

it("supports externally filtered results and leaves async selection open for its owner", async () => {
  const selected = vi.fn(), changed = vi.fn(), queryChanged = vi.fn();
  render(<CommandPalette open onOpenChange={changed} query="needle" onQueryChange={queryChanged} filterItems={false} closeOnSelect={false}
    items={[{ id: "path", label: "Title · transform/opacity", onSelect: selected }]} />);
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "next" } });
  expect(queryChanged).toHaveBeenCalledWith("next");
  await userEvent.click(screen.getByRole("option"));
  expect(selected).toHaveBeenCalledOnce(); expect(changed).not.toHaveBeenCalledWith(false);
});
