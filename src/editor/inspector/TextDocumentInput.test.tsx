import { fireEvent, render as renderPlain, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import userEvent from "@testing-library/user-event";
import type { ReactElement } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { PropertyField } from "./PropertyField";
import type { PropertyContext, PropertyValue } from "./types/properties";

const engine = vi.hoisted(() => ({ engineCall: vi.fn() }));
vi.mock("../lib/engine", async (original) => ({ ...await original<typeof import("../lib/engine")>(), ...engine }));
beforeEach(() => { engine.engineCall.mockReset().mockResolvedValue({ families: [{ family: "Inter", styles: ["Regular", "Bold"] }, { family: "Lobster", styles: ["Script"] }] }); });

function render(element: ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderPlain(element, { wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider> });
}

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

it.each([
  ["Ltr", "Rechts nach links", "Rtl"],
  ["Rtl", "Links nach rechts", "Ltr"],
])("changes %s direction through the existing property action, retaining all formatting", async (initial, label, direction) => {
  const user = userEvent.setup();
  const execute = vi.fn().mockResolvedValue(true);
  const source = { ...document, direction: initial, text: "שלום (L8)!\nHello — 123", paragraphs: [{ direction: initial, justify: "Right", indent_first: 12 }, { direction: initial, justify: "Center", space_after: 8 }] };
  render(<PropertyField property={{ ...property, value: source.text, document: source }} context={{ ...base, time: 1.5, execute }} />);
  await user.click(screen.getByRole("button", { name: "Textformat" }));
  const control = screen.getByRole("combobox", { name: "Source Text Schreibrichtung" });
  await user.click(control);
  await user.click(screen.getByRole("option", { name: label }));
  submit(control);
  await waitFor(() => expect(execute).toHaveBeenCalledExactlyOnceWith("prop.set", {
    comp: 1, layer: 2, path: property.path, time: 1.5, timeBase: "comp",
    value: { ...source, direction, paragraphs: source.paragraphs.map((paragraph) => ({ ...paragraph, direction })) },
  }));
});

it("shows mixed paragraph directions without changing them and resets on source/undo updates", async () => {
  const user = userEvent.setup();
  const execute = vi.fn().mockResolvedValue(true);
  const source = { ...document, text: "שלום\nHello", direction: "Rtl", paragraphs: [{ direction: "Rtl" }, { direction: "Ltr" }] };
  const mixed = { ...property, document: source, value: source.text };
  const { rerender } = render(<PropertyField property={mixed} context={{ ...base, execute }} />);
  await user.click(screen.getByRole("button", { name: "Textformat" }));
  const control = screen.getByRole("combobox", { name: "Source Text Schreibrichtung" });
  expect(control.textContent).toContain("Gemischt");
  expect(execute).not.toHaveBeenCalled();
  await user.click(control);
  expect(screen.getByRole("option", { name: "Gemischt" }).getAttribute("aria-disabled")).toBe("true");
  await user.click(screen.getByRole("option", { name: "Rechts nach links" }));
  fireEvent.keyDown(control, { key: "Escape" });
  expect(control.textContent).toContain("Gemischt");
  rerender(<PropertyField property={{ ...property, document: { ...document, direction: "Rtl" } }} context={{ ...base, execute }} />);
  expect(control.textContent).toContain("Rechts nach links");
  rerender(<PropertyField property={mixed} context={{ ...base, execute }} />);
  expect(control.textContent).toContain("Gemischt");
});

it("defaults to Ltr, disables direction while busy and rejects malformed expert directions", async () => {
  const user = userEvent.setup();
  const execute = vi.fn().mockResolvedValue(true);
  const { rerender } = render(<PropertyField property={property} context={{ ...base, execute, busy: true }} />);
  await user.click(screen.getByRole("button", { name: "Textformat" }));
  const control = screen.getByRole("combobox", { name: "Source Text Schreibrichtung" });
  expect(control.textContent).toContain("Links nach rechts");
  expect(control).toHaveProperty("disabled", true);
  rerender(<PropertyField property={property} context={{ ...base, execute }} />);
  await user.click(screen.getByRole("button", { name: "Dokumentdetails (JSON)" }));
  const details = screen.getByRole("textbox", { name: "Source Text Dokumentdetails" });
  fireEvent.change(details, { target: { value: JSON.stringify({ ...document, direction: "rtl" }) } });
  submit(details);
  expect(execute).not.toHaveBeenCalled();
  expect(screen.getByRole("alert")).toBeTruthy();
  fireEvent.keyDown(details, { key: "Escape" });
  await user.click(screen.getByRole("button", { name: "Textformat" }));
  expect(screen.getByRole("combobox", { name: "Source Text Schreibrichtung" }).textContent).toContain("Links nach rechts");
});

it("offers installed fonts and applies the choice at once to every text section", async () => {
  const user = userEvent.setup();
  const execute = vi.fn().mockResolvedValue(true);
  render(<PropertyField property={property} context={{ ...base, execute }} />);
  await user.click(screen.getByRole("button", { name: "Textformat" }));
  await waitFor(() => expect(engine.engineCall).toHaveBeenCalledWith("text.fonts"));
  await user.click(screen.getByRole("combobox", { name: "Source Text Schrift" }));
  await user.click(await screen.findByRole("option", { name: "Lobster" }));
  await waitFor(() => expect(execute).toHaveBeenCalledExactlyOnceWith("prop.set", expect.objectContaining({
    value: { ...document, font: "Lobster", style: "Script", runs: [{ len: 5, style: { faux_bold: true, font: "Lobster", style: "Script" } }] },
  })));
});

it("changes the text colour once the picker closes and keeps the opacity", async () => {
  const user = userEvent.setup();
  const execute = vi.fn().mockResolvedValue(true);
  const faded = { ...document, fill: [1, 0, 0, 0.5], runs: undefined };
  render(<PropertyField property={{ ...property, document: faded }} context={{ ...base, execute }} />);
  await user.click(screen.getByRole("button", { name: "Textformat" }));
  const colour = screen.getByLabelText("Source Text Farbe");
  expect(colour).toHaveProperty("value", "#ff0000");
  fireEvent.input(colour, { target: { value: "#00ff00" } });
  fireEvent.input(colour, { target: { value: "#ff0000" } });
  fireEvent(colour, new Event("change", { bubbles: true }));
  expect(execute).not.toHaveBeenCalled();
  fireEvent.change(colour, { target: { value: "#0000ff" } });
  await waitFor(() => expect(execute).toHaveBeenCalledExactlyOnceWith("prop.set", expect.objectContaining({
    value: expect.objectContaining({ fill: [0, 0, 1, 0.5], apply_fill: true }),
  })));
});

it("undoes the project step from a field without a pending edit and leaves typing to the field", () => {
  const execute = vi.fn().mockResolvedValue(true);
  render(<PropertyField property={property} context={{ ...base, execute }} />);
  const text = screen.getByRole("textbox", { name: "Source Text" });
  expect(fireEvent.keyDown(text, { key: "z", ctrlKey: true })).toBe(false);
  expect(execute).toHaveBeenCalledExactlyOnceWith("edit.undo");
  expect(fireEvent.keyDown(text, { key: "y", ctrlKey: true })).toBe(false);
  expect(fireEvent.keyDown(text, { key: "Z", ctrlKey: true, shiftKey: true })).toBe(false);
  expect(execute.mock.calls).toEqual([["edit.undo"], ["edit.redo"], ["edit.redo"]]);
  fireEvent.change(text, { target: { value: "Neu" } });
  expect(fireEvent.keyDown(text, { key: "z", ctrlKey: true })).toBe(true);
  expect(fireEvent.keyDown(text, { key: "y", ctrlKey: true })).toBe(true);
  expect(execute).toHaveBeenCalledTimes(3);
});
