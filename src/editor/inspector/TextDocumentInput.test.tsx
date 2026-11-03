import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { PropertyField } from "../property-field";
import type { PropertyContext, PropertyValue } from "../types/properties";

function submit(control: HTMLElement) {
  const form = control.closest("form");
  if (!form) throw new Error("Missing property form");
  fireEvent.submit(form);
}

const document = { text: "Hello", font: "Inter", style: "Regular", size: 72, justify: "Left", fill: [1, 0.5, 0, 1], tracking: 12, runs: [{ len: 5, style: { faux_bold: true } }], custom: { preserve: true } };
const property: PropertyValue = { uid: 12, name: "Source Text", path: "text/source", type: "text", value: document.text, document, keys: [] };
const base: PropertyContext = { comp: 1, layer: 2, time: 0, frameRate: 30, duration: 5, start: 0, stretch: 100, busy: false, execute: async () => true };

it("edits Unicode text without JSON and retains document formatting and expert fields", async () => {
  const user = userEvent.setup();
  const execute = vi.fn().mockResolvedValue(true);
  render(<PropertyField property={property} context={{ ...base, execute }} />);
  const text = screen.getByRole("textbox", { name: "Source Text" });
  expect(text).toHaveProperty("value", "Hello");
  expect(screen.queryByRole("textbox", { name: "Source Text Dokumentdetails" })).toBeNull();
  await user.clear(text);
  await user.type(text, 'Grüße 🌿\n"L8"');
  submit(text);
  await waitFor(() => expect(execute).toHaveBeenCalledExactlyOnceWith("prop.set", expect.objectContaining({ value: { ...document, text: 'Grüße 🌿\n"L8"' } })));
});

it("rejects an empty or non-positive size, supports recovery and resets on Escape", async () => {
  const user = userEvent.setup();
  const execute = vi.fn().mockResolvedValue(true);
  render(<PropertyField property={property} context={{ ...base, execute }} />);
  await user.click(screen.getByRole("button", { name: "Textformat" }));
  const size = screen.getByRole("spinbutton", { name: "Source Text Schriftgröße" });
  for (const value of ["", "0", "-2"]) {
    fireEvent.change(size, { target: { value } });
    submit(size);
    expect(execute).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(size).toHaveProperty("value", value);
  }
  fireEvent.change(size, { target: { value: "96" } });
  submit(size);
  await waitFor(() => expect(execute).toHaveBeenCalledWith("prop.set", expect.objectContaining({ value: { ...document, size: 96 } })));
  fireEvent.change(size, { target: { value: "120" } });
  fireEvent.keyDown(size, { key: "Escape" });
  expect(size).toHaveProperty("value", "72");
});

it("keeps the text control mounted while the engine updates, and exposes JSON only on request", async () => {
  const user = userEvent.setup();
  const { rerender } = render(<PropertyField property={property} context={base} />);
  const text = screen.getByRole("textbox", { name: "Source Text" });
  text.focus();
  rerender(<PropertyField property={{ ...property, value: "Updated", document: { ...document, text: "Updated" } }} context={base} />);
  expect(screen.getByRole("textbox", { name: "Source Text" })).toBe(text);
  expect(text).toHaveProperty("value", "Updated");
  expect(window.document.activeElement).toBe(text);
  await user.click(screen.getByRole("button", { name: "Dokumentdetails (JSON)" }));
  const details = screen.getByRole("textbox", { name: "Source Text Dokumentdetails" });
  fireEvent.change(details, { target: { value: "{" } });
  submit(details);
  expect(screen.getByRole("alert")).toBeTruthy();
  expect(screen.getByRole("textbox", { name: "Source Text Dokumentdetails" })).toBe(details);
  fireEvent.keyDown(details, { key: "Escape" });
  expect(screen.getByRole("textbox", { name: "Source Text" })).toHaveProperty("value", "Updated");
});
