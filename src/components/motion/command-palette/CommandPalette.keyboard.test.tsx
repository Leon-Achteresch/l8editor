import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { CommandPalette } from "../command-palette";

it("lets Tab reach the empty category action and Enter repeat the search across categories", async () => {
  const user = userEvent.setup();
  const choose = vi.fn();
  render(<CommandPalette open categories={["Datei", "Ebene"]} items={[
    { id: "open", group: "Datei", label: "Öffnen", onSelect: choose },
    { id: "rename", group: "Ebene", label: "Umbenennen", onSelect: choose },
  ]} />);
  await user.click(screen.getByRole("button", { name: "Datei" }));
  const field = screen.getByRole("combobox");
  await user.type(field, "umbenennen");
  const recovery = screen.getByRole("button", { name: "In allen Bereichen suchen" });
  expect(screen.getByText("Zur Aktion")).toBeTruthy();
  expect(screen.queryByText("Auswählen")).toBeNull();
  await user.tab();
  expect(document.activeElement).toBe(recovery);
  await user.tab({ shift: true });
  expect(document.activeElement).toBe(field);
  await user.tab({ shift: true });
  expect(document.activeElement).toBe(recovery);
  await user.keyboard("{Enter}");
  expect(document.activeElement).toBe(field);
  expect(field).toHaveProperty("value", "umbenennen");
  expect(screen.getByRole("option", { name: "Umbenennen" })).toBeTruthy();
  expect(choose).not.toHaveBeenCalled();
});

it("offers a search across categories when the only matching command is ungrouped", async () => {
  const user = userEvent.setup();
  render(<CommandPalette open categories={["Datei"]} items={[
    { id: "open", group: "Datei", label: "Öffnen", onSelect: vi.fn() },
    { id: "help", label: "Hilfe", onSelect: vi.fn() },
  ]} />);
  const field = screen.getByRole("combobox");
  await user.click(field);
  await user.tab();
  expect(field.getAttribute("placeholder")).toBe("In Datei suchen …");
  await user.type(field, "Hilfe");
  await user.tab();
  await user.keyboard("{Enter}");
  expect(screen.getByRole("option", { name: "Hilfe" })).toBeTruthy();
});

it("activates the focused option even when the pointer highlights a different row", async () => {
  const user = userEvent.setup();
  const first = vi.fn(), second = vi.fn();
  vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame"] });
  try {
    render(<CommandPalette open closeOnSelect={false} items={[
      { id: "a", label: "Anlegen", onSelect: first },
      { id: "b", label: "Bearbeiten", onSelect: second },
    ]} />);
    await user.click(screen.getByRole("option", { name: "Bearbeiten" }));
    act(() => vi.advanceTimersToNextFrame());
    expect(document.activeElement).toBe(screen.getByRole("option", { name: "Bearbeiten" }));
    fireEvent.mouseMove(screen.getByRole("option", { name: "Anlegen" }));
    await user.keyboard("{Enter}");
    expect(second).toHaveBeenCalledTimes(2);
    expect(first).not.toHaveBeenCalled();
  } finally {
    vi.useRealTimers();
  }
});
