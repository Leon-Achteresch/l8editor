import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { PropertyGroup } from "../inspector/PropertyGroup";
import type { PropertyContext } from "../inspector/types/properties";

const context: PropertyContext = { comp: 1, layer: 2, time: 0, frameRate: 30, duration: 5, start: 0, stretch: 100, busy: false, execute: vi.fn() };
const group = { uid: 10, path: "effects", name: "Effects", children: [{ uid: 42, path: "effects/#1", name: "Blur", children: [] }] };

it.each([["Zurücksetzen", "effect.reset"], ["Duplizieren", "effect.duplicate"], ["Entfernen", "effect.remove"]])("%s targets only its effect without expanding the group", async (label, command) => {
  const user = userEvent.setup();
  const execute = vi.fn().mockResolvedValue(true);
  render(<PropertyGroup group={group} context={{ ...context, execute }} />);
  const disclosure = screen.getByRole("button", { name: "Blur" });
  await user.click(screen.getByRole("button", { name: "Blur bearbeiten" }));
  expect(disclosure.getAttribute("aria-expanded")).toBe("false");
  await user.click(screen.getByRole("menuitem", { name: label }));
  expect(execute).toHaveBeenCalledExactlyOnceWith(command, { comp: 1, layer: 2, effect: 42 });
});

it("disables its menu while pending and preserves a visible error for retry", async () => {
  const user = userEvent.setup();
  let finish: (value: boolean) => void = () => {};
  const execute = vi.fn(() => new Promise<boolean>((resolve) => { finish = resolve; }));
  render(<PropertyGroup group={group} context={{ ...context, execute }} />);
  await user.click(screen.getByRole("button", { name: "Blur bearbeiten" }));
  await user.click(screen.getByRole("menuitem", { name: "Entfernen" }));
  expect(screen.getByRole("button", { name: "Blur bearbeiten" })).toHaveProperty("disabled", true);
  await act(async () => finish(false));
  expect(screen.getByRole("alert").textContent).toContain("nicht geändert");
  expect(screen.getByRole("button", { name: "Blur bearbeiten" })).toHaveProperty("disabled", false);
});

it("keeps busy actions unavailable and recovers from thrown errors", async () => {
  const user = userEvent.setup();
  const execute = vi.fn().mockRejectedValueOnce(new Error("Änderung fehlgeschlagen")).mockResolvedValue(true);
  const view = render(<PropertyGroup group={group} context={{ ...context, busy: true, execute }} />);
  expect(screen.getByRole("button", { name: "Blur bearbeiten" })).toHaveProperty("disabled", true);
  view.rerender(<PropertyGroup group={group} context={{ ...context, execute }} />);
  await user.click(screen.getByRole("button", { name: "Blur bearbeiten" }));
  await user.click(screen.getByRole("menuitem", { name: "Zurücksetzen" }));
  expect((await screen.findByRole("alert")).textContent).toBe("Änderung fehlgeschlagen");
  await user.click(screen.getByRole("button", { name: "Blur bearbeiten" }));
  await user.click(screen.getByRole("menuitem", { name: "Zurücksetzen" }));
  expect(execute).toHaveBeenCalledTimes(2);
  expect(screen.queryByRole("alert")).toBeNull();
});

it("opens from the keyboard and restores focus after Escape", async () => {
  const user = userEvent.setup();
  render(<PropertyGroup group={group} context={context} />);
  const trigger = screen.getByRole("button", { name: "Blur bearbeiten" });
  trigger.focus();
  await user.keyboard("{Enter}");
  expect(screen.getByRole("menuitem", { name: "Entfernen" })).toBeTruthy();
  await user.keyboard("{Escape}");
  expect(screen.queryByRole("menu")).toBeNull();
  expect(document.activeElement).toBe(trigger);
});
