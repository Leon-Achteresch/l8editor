import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { CompositionSettingsPanel } from "./CompositionSettingsPanel";

const comp = { id: 7, name: "Intro", width: 1920, height: 1080, frameRate: 30000 / 1001, duration: 5, layers: [] };

it("applies only edited settings to the explicit composition", async () => {
  const user = userEvent.setup();
  const execute = vi.fn().mockResolvedValue(true);
  render(<CompositionSettingsPanel comp={comp} busy={false} execute={execute} />);
  expect(screen.getByRole("button", { name: "Übernehmen" })).toHaveProperty("disabled", true);
  await user.clear(screen.getByRole("spinbutton", { name: "Kompositionsbildrate" }));
  await user.type(screen.getByRole("spinbutton", { name: "Kompositionsbildrate" }), "24");
  await user.click(screen.getByRole("button", { name: "Übernehmen" }));
  expect(execute).toHaveBeenCalledExactlyOnceWith("comp.settings", { comp: 7, frameRate: 24 });
});

it("stages a format preset and custom dimensions until applied", async () => {
  const user = userEvent.setup();
  const execute = vi.fn().mockResolvedValue(true);
  render(<CompositionSettingsPanel comp={comp} busy={false} execute={execute} />);
  await user.click(screen.getByRole("combobox", { name: "Bildformat" }));
  await user.click(screen.getByRole("option", { name: "9:16 · Hochformat" }));
  expect(screen.getByRole("spinbutton", { name: "Kompositionsbreite" })).toHaveProperty("value", "1080");
  expect(screen.getByRole("spinbutton", { name: "Kompositionshöhe" })).toHaveProperty("value", "1920");
  expect(execute).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "Übernehmen" }));
  expect(execute).toHaveBeenCalledExactlyOnceWith("comp.settings", { comp: 7, width: 1080, height: 1920 });
});

it("rejects durations shorter than a frame without sending a command", async () => {
  const user = userEvent.setup();
  const execute = vi.fn();
  render(<CompositionSettingsPanel comp={comp} busy={false} execute={execute} />);
  await user.clear(screen.getByRole("spinbutton", { name: "Kompositionsdauer" }));
  await user.type(screen.getByRole("spinbutton", { name: "Kompositionsdauer" }), "0.001");
  await user.click(screen.getByRole("button", { name: "Übernehmen" }));
  expect(screen.getByRole("alert").textContent).toContain("mindestens ein Frame");
  expect(execute).not.toHaveBeenCalled();
});

it("shows engine failures and refreshes fields after undo or a composition switch", async () => {
  const user = userEvent.setup();
  const execute = vi.fn().mockResolvedValue(false);
  const { rerender } = render(<CompositionSettingsPanel comp={comp} busy={false} execute={execute} />);
  await user.clear(screen.getByRole("textbox", { name: "Kompositionsname" }));
  await user.type(screen.getByRole("textbox", { name: "Kompositionsname" }), "Renamed");
  await user.click(screen.getByRole("button", { name: "Übernehmen" }));
  expect(screen.getByRole("alert").textContent).toContain("nicht übernommen");
  rerender(<CompositionSettingsPanel comp={{ ...comp, id: 8, name: "Portrait", width: 1080, height: 1920 }} busy={false} execute={execute} />);
  expect(screen.getByRole("textbox", { name: "Kompositionsname" })).toHaveProperty("value", "Portrait");
  expect(screen.queryByRole("alert")).toBeNull();
  expect(screen.getByRole("button", { name: "Übernehmen" })).toHaveProperty("disabled", true);
  rerender(<CompositionSettingsPanel comp={{ ...comp, width: 1280 }} busy execute={execute} />);
  expect(screen.getByRole("spinbutton", { name: "Kompositionsbreite" })).toHaveProperty("disabled", true);
});

it("offers an honest empty state without editable defaults", () => {
  render(<CompositionSettingsPanel comp={null} busy={false} execute={vi.fn()} />);
  expect(screen.queryByRole("spinbutton")).toBeNull();
  expect(screen.getByText(/Öffne eine Komposition/)).toBeTruthy();
});

it("updates saved settings without replacing the focused field", async () => {
  const user = userEvent.setup();
  const execute = vi.fn().mockResolvedValue(true);
  const { rerender } = render(<CompositionSettingsPanel comp={comp} busy={false} execute={execute} />);
  const name = screen.getByRole("textbox", { name: "Kompositionsname" });
  await user.click(name);
  rerender(<CompositionSettingsPanel comp={{ ...comp, name: "Renamed" }} busy={false} execute={execute} />);
  expect(screen.getByRole("textbox", { name: "Kompositionsname" })).toBe(name);
  expect(name).toHaveProperty("value", "Renamed");
  expect(document.activeElement).toBe(name);
});
