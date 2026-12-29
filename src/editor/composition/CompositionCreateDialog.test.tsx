import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { CompositionCreateDialog } from "./CompositionCreateDialog";

it("creates a named vertical composition from a preset with custom timing", async () => {
  const user = userEvent.setup();
  const execute = vi.fn().mockResolvedValue(true);
  const onClose = vi.fn();
  render(<CompositionCreateDialog busy={false} execute={execute} onClose={onClose} />);
  const name = screen.getByRole("textbox", { name: "Kompositionsname" });
  await user.clear(name);
  await user.type(name, "Studio Launch");
  await user.click(screen.getByRole("combobox", { name: "Bildformat" }));
  await user.click(screen.getByRole("option", { name: "9:16 · Hochformat" }));
  const duration = screen.getByRole("spinbutton", { name: "Kompositionsdauer" });
  await user.clear(duration);
  await user.type(duration, "8");
  await user.click(screen.getByRole("button", { name: "Komposition erstellen" }));
  expect(execute).toHaveBeenCalledExactlyOnceWith("comp.new", { name: "Studio Launch", width: 1080, height: 1920, frameRate: 30, duration: 8 });
  await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
});

it("keeps the draft after engine failure and allows retry", async () => {
  const user = userEvent.setup();
  const execute = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  const onClose = vi.fn();
  render(<CompositionCreateDialog busy={false} execute={execute} onClose={onClose} />);
  await user.click(screen.getByRole("button", { name: "Komposition erstellen" }));
  expect(await screen.findByRole("alert")).toBeTruthy();
  expect(onClose).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "Komposition erstellen" }));
  await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
});

it("cancels without writing to the engine", async () => {
  const user = userEvent.setup();
  const execute = vi.fn();
  const onClose = vi.fn();
  render(<CompositionCreateDialog busy={false} execute={execute} onClose={onClose} />);
  await user.click(screen.getByRole("button", { name: "Abbrechen" }));
  expect(onClose).toHaveBeenCalledOnce();
  expect(execute).not.toHaveBeenCalled();
});


it("creates only one composition for submissions in the same event turn", async () => {
  let finish: (value: boolean) => void = () => {};
  const execute = vi.fn(() => new Promise<boolean>((resolve) => { finish = resolve; }));
  const onClose = vi.fn();
  render(<CompositionCreateDialog busy={false} execute={execute} onClose={onClose} />);
  const form = screen.getByRole("button", { name: "Komposition erstellen" }).closest("form");
  if (!form) throw new Error("Missing composition form");
  act(() => { fireEvent.submit(form); fireEvent.submit(form); });
  expect(execute).toHaveBeenCalledTimes(1);
  expect(screen.getByRole("button", { name: "Abbrechen" })).toHaveProperty("disabled", true);
  fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
  expect(onClose).not.toHaveBeenCalled();
  await act(async () => finish(true));
  expect(onClose).toHaveBeenCalledOnce();
});

it("retains a Unicode draft after rejection and clears it only when cancelled", async () => {
  const user = userEvent.setup();
  const execute = vi.fn().mockRejectedValue(new Error("Verbindung unterbrochen"));
  const onClose = vi.fn();
  render(<CompositionCreateDialog busy={false} execute={execute} onClose={onClose} />);
  const field = screen.getByRole("textbox", { name: "Kompositionsname" });
  await user.clear(field); await user.type(field, "Intro 🌿");
  await user.click(screen.getByRole("button", { name: "Komposition erstellen" }));
  expect((await screen.findByRole("alert")).textContent).toContain("Verbindung unterbrochen");
  expect(field).toHaveProperty("value", "Intro 🌿");
  expect(onClose).not.toHaveBeenCalled();
  await user.keyboard("{Escape}");
  expect(onClose).toHaveBeenCalledOnce();
});

it("marks only the invalid fields after a rejected submit and clears them on edit", async () => {
  const user = userEvent.setup();
  const execute = vi.fn();
  render(<CompositionCreateDialog busy={false} execute={execute} onClose={vi.fn()} />);
  const width = screen.getByRole("spinbutton", { name: "Kompositionsbreite" });
  const frameRate = screen.getByRole("spinbutton", { name: "Kompositionsbildrate" });
  await user.clear(width);
  await user.type(width, "2");
  await user.clear(frameRate);
  await user.click(screen.getByRole("button", { name: "Komposition erstellen" }));
  expect(execute).not.toHaveBeenCalled();
  expect(width.getAttribute("aria-invalid")).toBe("true");
  expect(frameRate.getAttribute("aria-invalid")).toBe("true");
  expect(screen.getByRole("spinbutton", { name: "Kompositionshöhe" }).getAttribute("aria-invalid")).toBeNull();
  await user.type(width, "0");
  expect(width.getAttribute("aria-invalid")).toBeNull();
});
