import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { CommandPalette } from "../command-palette";

it("highlights accent-insensitive matches using the original spelling", () => {
  render(<CommandPalette open items={[{ id: "street", label: "Straße öffnen", onSelect: vi.fn() }]} />);
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "offnen strasse" } });
  const option = screen.getByRole("option");
  expect(option.textContent).toBe("Straße öffnen");
  expect(Array.from(option.querySelectorAll("mark"), mark => mark.textContent)).toEqual(["Straße", "öffnen"]);
});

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

it("finds German spellings and acronym boundaries across command fields and refreshes changed entries", () => {
  const item = { id: "a", label: "TXTImport", group: "Maßstab", onSelect: vi.fn() };
  const { rerender } = render(<CommandPalette open items={[item]} />);
  const input = screen.getByRole("combobox");
  fireEvent.change(input, { target: { value: "txtimport" } });
  expect(screen.getByRole("option", { name: "TXTImport" })).toBeTruthy();
  fireEvent.change(input, { target: { value: "massstab imprt" } });
  expect(screen.getByRole("option", { name: "TXTImport" })).toBeTruthy();
  rerender(<CommandPalette open items={[{ ...item, label: "Skalieren" }]} />);
  expect(screen.queryByRole("option")).toBeNull();
  fireEvent.change(input, { target: { value: " skalieren " } });
  expect(screen.getByRole("option", { name: "Skalieren" })).toBeTruthy();
});

it("opens with the query supplied by its owner and only reports user edits", () => {
  const changed = vi.fn();
  const items = [{ id: "scale", label: "Skalieren", onSelect: vi.fn() }];
  const view = render(<CommandPalette open={false} items={items} query="" onQueryChange={changed} />);
  view.rerender(<CommandPalette open items={items} query="skal" onQueryChange={changed} />);
  expect(screen.getByRole("combobox")).toHaveProperty("value", "skal");
  expect(screen.getByRole("option", { name: "Skalieren" })).toBeTruthy();
  expect(changed).not.toHaveBeenCalled();
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "neuer Text" } });
  expect(changed).toHaveBeenCalledExactlyOnceWith("neuer Text");
});

it("keeps pointer, keyboard and option identities aligned when interleaved groups reorder", async () => {
  const choose = vi.fn();
  const items = [
    { id: "a", label: "Anlegen", group: "Datei", onSelect: () => choose("a") },
    { id: "b", label: "Einfügen", group: "Bearbeiten", onSelect: () => choose("b") },
    { id: "c", label: "Speichern", group: "Datei", onSelect: () => choose("c") },
  ];
  const view = render(<CommandPalette open items={items} closeOnSelect={false} />);
  const field = screen.getByRole("combobox");
  const active = () => document.getElementById(field.getAttribute("aria-activedescendant") ?? "");
  fireEvent.keyDown(field, { key: "ArrowDown" });
  expect(active()).toBe(screen.getByRole("option", { name: "Speichern" }));
  fireEvent.keyDown(field, { key: "Enter" });
  expect(choose).toHaveBeenLastCalledWith("c");
  fireEvent.mouseMove(screen.getByRole("option", { name: "Einfügen" }));
  view.rerender(<CommandPalette open items={[items[1], items[0], items[2]]} closeOnSelect={false} />);
  expect(active()).toBe(screen.getByRole("option", { name: "Einfügen" }));
  fireEvent.keyDown(field, { key: "Enter" });
  expect(choose).toHaveBeenLastCalledWith("b");
  await userEvent.click(screen.getByRole("option", { name: "Anlegen" }));
  expect(choose).toHaveBeenLastCalledWith("a");
});
