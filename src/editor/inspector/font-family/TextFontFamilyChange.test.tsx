import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, expect, it, vi } from "vitest";
import { PropertyField } from "../PropertyField";
import { TextFontFamilyChange } from "./TextFontFamilyChange";
import fixture from "./test/font-family-plan.json";
import document from "./test/text-document.json";
import { engineCall } from "../../lib/engine";
import type { PropertyContext, PropertyValue } from "../types/properties";

vi.mock("../../lib/engine", () => ({ engineCall: vi.fn() }));
const property: PropertyValue = { uid: 12, name: "Source Text", path: "text/sourceText", type: "text", value: document.text, document,
  keys: [0, 1].map(time => ({ time, value: document, in: "Hold", out: "Hold" })) };
const base: PropertyContext = { projectGeneration: 1, revision: 1, comp: 1, layer: 2, layerName: "Title", time: 0, frameRate: 25, duration: 5, start: 0, stretch: 100, busy: false, execute: async () => true };
beforeEach(() => { vi.mocked(engineCall).mockReset().mockResolvedValue(fixture); });
function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const execute = vi.fn().mockResolvedValue(true);
  const view = render(<QueryClientProvider client={client}><PropertyField property={property} context={{ ...base, execute }} /></QueryClientProvider>);
  return { ...view, client, execute, change: (context: Partial<PropertyContext> = {}, nextProperty = property) => view.rerender(<QueryClientProvider client={client}><PropertyField property={nextProperty} context={{ ...base, ...context, execute }} /></QueryClientProvider>) };
}
async function open() { fireEvent.click(screen.getByRole("button", { name: "Schriftfamilie zuordnen" })); await screen.findByRole("combobox", { name: "Zielfamilie" }); }
async function choose(label: string, value: string) {
  const user = userEvent.setup(); await user.click(screen.getByRole("combobox", { name: label })); await user.click(screen.getByRole("option", { name: value }));
}
async function mapAll(family = "JetBrains Mono") {
  await choose("Zielfamilie", family);
  for (const source of fixture.sources) await choose(`Zielschnitt für ${source.family} ${source.style}`, "Regular");
}

it("uses the existing inspector and requires every source style mapping plus separate confirmation", async () => {
  const view = setup(); expect(engineCall).not.toHaveBeenCalled(); await open();
  expect(screen.getByRole("textbox", { name: "Source Text" })).toHaveProperty("value", document.text.replace(/\r\n/g, "\n"));
  const apply = screen.getByRole("button", { name: "Schriftzuordnung anwenden" });
  expect(apply.hasAttribute("disabled")).toBe(true);
  await choose("Zielfamilie", "JetBrains Mono");
  expect(screen.getAllByText(/Kein gleichnamiger Schnitt/)).toHaveLength(2);
  for (const source of fixture.sources) {
    expect(apply.hasAttribute("disabled")).toBe(true);
    await choose(`Zielschnitt für ${source.family} ${source.style}`, "Regular");
  }
  expect(apply.hasAttribute("disabled")).toBe(true); expect(view.execute).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("checkbox", { name: "Basis und alle Text-Keyframes dieser Ebene ändern" })); fireEvent.click(apply);
  await waitFor(() => expect(view.execute).toHaveBeenCalledExactlyOnceWith("layer.setText", {
    comp: 1, layer: 2, prop: 12, expectedRevision: 14, targetFamily: "JetBrains Mono",
    fontFamilyMap: [{ source: 0, style: "Regular" }, { source: 1, style: "Regular" }, { source: 2, style: "Regular" }], confirmFontChange: true,
  }));
  expect(view.execute.mock.calls[0]?.[1]).not.toHaveProperty("value");
  expect(view.execute.mock.calls[0]?.[1]).not.toHaveProperty("text"); view.client.clear();
});
it("offers the mapping only on structured native Source Text properties", () => {
  const view = setup();
  view.change({}, { ...property, path: "effect/text" });
  expect(screen.queryByRole("button", { name: "Schriftfamilie zuordnen" })).toBeNull();
  view.change({}, { ...property, document: undefined });
  expect(screen.queryByRole("button", { name: "Schriftfamilie zuordnen" })).toBeNull();
  expect(engineCall).not.toHaveBeenCalled(); view.client.clear();
});
it("clears choices and consent after changing the family or any mapped style", async () => {
  const view = setup(); await open(); await mapAll("Inter");
  fireEvent.click(screen.getByRole("checkbox"));
  await choose("Zielschnitt für Inter Bold", "Bold");
  expect(screen.getByRole("button", { name: "Schriftzuordnung anwenden" }).hasAttribute("disabled")).toBe(true);
  fireEvent.click(screen.getByRole("checkbox")); await choose("Zielfamilie", "Noto Serif");
  for (const source of fixture.sources) expect(screen.getByRole("combobox", { name: `Zielschnitt für ${source.family} ${source.style}` }).textContent).toContain("Schnitt zuordnen");
  expect(screen.getByRole("checkbox").getAttribute("aria-checked")).toBe("false"); expect(view.execute).not.toHaveBeenCalled(); view.client.clear();
});
it("resets mappings across project, selection, time and revision changes with reused property IDs", async () => {
  const view = setup(); await open(); await mapAll(); fireEvent.click(screen.getByRole("checkbox"));
  view.change({ projectGeneration: 2 }); await screen.findByRole("combobox", { name: "Zielfamilie" });
  expect(screen.getByRole("combobox", { name: "Zielfamilie" }).textContent).toContain("Familie wählen");
  await mapAll(); fireEvent.click(screen.getByRole("checkbox")); view.change({ projectGeneration: 2, revision: 2, time: 1 });
  await screen.findByRole("combobox", { name: "Zielfamilie" });
  expect(screen.getByRole("checkbox").getAttribute("aria-checked")).toBe("false");
  vi.mocked(engineCall).mockResolvedValue({ ...fixture, layer: 3 });
  view.change({ projectGeneration: 2, revision: 3, layer: 3 }); await screen.findByRole("combobox", { name: "Zielfamilie" });
  expect(screen.getByRole("combobox", { name: "Zielfamilie" }).textContent).toContain("Familie wählen");
  expect(view.execute).not.toHaveBeenCalled(); view.client.clear();
});
it("does not let late replies replace a new target or a native validation error", async () => {
  let resolve: (value: unknown) => void = () => {};
  vi.mocked(engineCall).mockImplementationOnce(() => new Promise(done => { resolve = done; }));
  const view = setup(); fireEvent.click(screen.getByRole("button", { name: "Schriftfamilie zuordnen" }));
  await waitFor(() => expect(engineCall).toHaveBeenCalled());
  vi.mocked(engineCall).mockRejectedValue("Source Text mit Expression bleibt unverändert.");
  view.change({ projectGeneration: 2, revision: 2 }); await screen.findByText("Source Text mit Expression bleibt unverändert.");
  await act(async () => resolve(fixture));
  expect(screen.queryByRole("combobox", { name: "Zielfamilie" })).toBeNull(); expect(view.execute).not.toHaveBeenCalled(); view.client.clear();
});
it("blocks an outstanding text draft and never starts inspection while it is dirty", async () => {
  const client = new QueryClient();
  render(<QueryClientProvider client={client}><TextFontFamilyChange property={property} context={base} dirty /></QueryClientProvider>);
  fireEvent.click(screen.getByRole("button", { name: "Schriftfamilie zuordnen" }));
  await screen.findByText(/Texteingabe zuerst/); expect(engineCall).not.toHaveBeenCalled(); client.clear();
});
it("handles empty/malformed inspections and busy targets without an apply control", async () => {
  vi.mocked(engineCall).mockResolvedValue({ ...fixture, families: [] }); const view = setup();
  fireEvent.click(screen.getByRole("button", { name: "Schriftfamilie zuordnen" })); await screen.findByRole("alert");
  expect(screen.queryByRole("button", { name: "Schriftzuordnung anwenden" })).toBeNull();
  view.change({ busy: true }); await screen.findByText(/Textebene wird aktualisiert/); expect(view.execute).not.toHaveBeenCalled(); view.client.clear();
});
it("cancels without mutations and reports failed submissions without retaining consent", async () => {
  const view = setup(); await open(); await mapAll();
  fireEvent.click(screen.getByRole("checkbox")); fireEvent.click(screen.getByRole("button", { name: "Zuordnung verwerfen" }));
  expect(view.execute).not.toHaveBeenCalled(); fireEvent.click(screen.getByRole("button", { name: "Schriftfamilie zuordnen" }));
  fireEvent.click(screen.getByRole("button", { name: "Schriftfamilie zuordnen" }));
  expect(screen.getByRole("checkbox").getAttribute("aria-checked")).toBe("false");
  await mapAll(); fireEvent.click(screen.getByRole("checkbox"));
  view.execute.mockResolvedValueOnce(false);
  fireEvent.click(screen.getByRole("button", { name: "Schriftzuordnung anwenden" }));
  await screen.findByText(/Schriftwechsel nicht übernommen/);
  expect(screen.getByRole("checkbox").getAttribute("aria-checked")).toBe("false"); view.client.clear();
});
it("prevents repeated submissions and ignores completion after a context switch", async () => {
  const view = setup(); await open(); await mapAll();
  let resolve: (value: boolean) => void = () => {};
  view.execute.mockImplementationOnce(() => new Promise(done => { resolve = done; }));
  fireEvent.click(screen.getByRole("checkbox")); const apply = screen.getByRole("button", { name: "Schriftzuordnung anwenden" });
  fireEvent.click(apply); fireEvent.click(apply); expect(view.execute).toHaveBeenCalledTimes(1);
  view.change({ projectGeneration: 2 }); await screen.findByRole("combobox", { name: "Zielfamilie" });
  await act(async () => resolve(true)); expect(screen.queryByText(/Schriftzuordnung übernommen/)).toBeNull();
  expect(screen.getByRole("combobox", { name: "Zielfamilie" }).textContent).toContain("Familie wählen"); view.client.clear();
});
