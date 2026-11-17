import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, expect, it, vi } from "vitest";
import { TextFontFamilyChange } from "../TextFontFamilyChange";
import { FontBatchProvider } from "./FontBatchProvider";
import { engineCall } from "../../../lib/engine";
import single from "../test/font-family-plan.json";
import fixture from "./test/font-batch-plan.json";
import document from "../test/text-document.json";
import type { PropertyContext, PropertyValue } from "../../types/properties";

vi.mock("../../../lib/engine", () => ({ engineCall: vi.fn() }));
const property: PropertyValue = { uid: 12, name: "Source Text", path: "text/sourceText", type: "text", value: document.text, document, keys: [] };
const base: PropertyContext = { projectGeneration: 1, revision: 1, comp: 1, layer: 2, layerName: "First title", time: 0, frameRate: 25, duration: 3, start: 0, stretch: 100, busy: false, execute: async () => true };
function response(params: Record<string, unknown>) {
  if (!Array.isArray(params.targets)) return { ...single, ...params };
  const count = params.targets.length;
  const result = { ...fixture, targets: fixture.targets.slice(0,count), sources: fixture.sources.map(s => ({ ...s, records: s.records * count / 2 })) };
  if (!params.targetFamily) return result;
  const mapping = Array.isArray(params.fontFamilyMap) ? params.fontFamilyMap : [];
  const choices = mapping.map(raw => { if (!raw || typeof raw !== "object" || !("source" in raw) || !("style" in raw)) throw new Error("Invalid fixture mapping"); return { source: Number(raw.source), style: raw.style === null ? null : String(raw.style) }; });
  const changed = choices.some(c => c.style !== null) ? 3 : 0;
  return { ...result, targets: result.targets.map(t => ({ ...t, changedDocuments: changed })), changedDocuments: changed * count,
    mapping: { targetFamily: String(params.targetFamily), fontFamilyMap: choices, faces: choices.filter(c => c.style !== null).map(c => ({ source: c.source, face: 5, instance: null })) } };
}
beforeEach(() => { vi.mocked(engineCall).mockReset().mockImplementation(async (_command, params = {}) => response(params)); });
function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const execute = vi.fn().mockResolvedValue(true);
  const element = (context: Partial<PropertyContext> = {}, uid = 12, dirty = false) => <QueryClientProvider client={client}><FontBatchProvider generation={context.projectGeneration ?? 1}>
    <TextFontFamilyChange context={{ ...base, ...context, execute }} property={{ ...property, uid }} dirty={dirty} />
  </FontBatchProvider></QueryClientProvider>;
  const view = render(element());
  return { ...view, execute, change: (context: Partial<PropertyContext> = {}, uid = 12, dirty = false) => view.rerender(element(context,uid,dirty)) };
}
async function openInspector() {
  fireEvent.click(screen.getByRole("button", { name: "Schriftfamilie zuordnen" }));
  await screen.findByRole("button", { name: "Für Sammelwechsel merken" });
}
async function collectBoth(view: ReturnType<typeof setup>) {
  await openInspector(); fireEvent.click(screen.getByRole("button", { name: "Für Sammelwechsel merken" }));
  view.change({ comp: 100, layer: 101, layerName: "Second title" },112);
  fireEvent.click(screen.getByRole("button", { name: "Für Sammelwechsel merken" }));
  fireEvent.click(screen.getByRole("button", { name: "Sammelwechsel (2) …" }));
  await screen.findByRole("combobox", { name: "Sammel-Zielfamilie" });
}
async function choose(label: string, value: string) {
  const user=userEvent.setup(); await user.click(screen.getByRole("combobox", { name: label })); await user.click(screen.getByRole("option", { name: value }));
}
async function plan(keepAll = false) {
  await choose("Sammel-Zielfamilie", "JetBrains Mono");
  for (const s of fixture.sources) await choose(`Sammel-Zielschnitt für ${s.family} ${s.style}`, keepAll || s.style === "Italic" ? "Beibehalten" : "Regular");
  fireEvent.click(screen.getByRole("button", { name: "Gemeinsamen Plan prüfen" }));
  await screen.findByRole("list", { name: "Geplanter Schriftwechsel" });
}
function confirmAndApply() {
  fireEvent.click(screen.getByRole("checkbox", { name: "Alle geplanten Änderungen gemeinsam übernehmen" }));
  fireEvent.click(screen.getByRole("button", { name: "Sammelwechsel anwenden" }));
}
it("collects explicit targets across comps and sends exactly one complete confirmed native plan", async () => {
  const view=setup();await collectBoth(view);await plan();
  expect(within(screen.getByRole("list", { name: "Geplanter Schriftwechsel" })).getByText("First / First title")).toBeTruthy();
  expect(view.execute).not.toHaveBeenCalled(); confirmAndApply();
  await waitFor(() => expect(view.execute).toHaveBeenCalledOnce());
  const params=view.execute.mock.calls[0][1];
  expect(params.targets).toEqual(fixture.targets.map(({comp,layer,prop}) => ({comp,layer,prop})));
  expect(params.fontFamilyMap).toEqual([{source:0,style:"Regular"},{source:1,style:null},{source:2,style:"Regular"}]);
  expect(params.expectedPlan.mapping.fontFamilyMap).toEqual(params.fontFamilyMap);
  expect(params.confirmFontChange).toBe(true);
});
it("forgets confirmation and prepared plan on mapping changes; no-op needs no apply", async () => {
  const view=setup();await collectBoth(view);await plan();
  fireEvent.click(screen.getByRole("checkbox", { name: "Alle geplanten Änderungen gemeinsam übernehmen" }));
  await choose("Sammel-Zielschnitt für Inter Bold", "Beibehalten");
  expect(screen.queryByRole("list", { name: "Geplanter Schriftwechsel" })).toBeNull();
  await plan(true);expect(screen.getByText("Keine gespeicherte Schrift würde geändert.")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Sammelwechsel anwenden" })).toBeNull();expect(view.execute).not.toHaveBeenCalled();
});
it.each([false,new Error("Stale native font inventory")])("drops prepared consent after failed atomic apply %j", async result => {
  const view=setup();await collectBoth(view);await plan();
  if (result instanceof Error) view.execute.mockRejectedValueOnce(result);else view.execute.mockResolvedValueOnce(result);
  confirmAndApply();await screen.findByRole("alert");
  expect(screen.queryByRole("checkbox", { name: "Alle geplanten Änderungen gemeinsam übernehmen" })).toBeNull();
});
it("locks removal, escape, closing and double submissions while apply is pending", async () => {
  const view=setup();await collectBoth(view);await plan();
  let finish:(result:boolean)=>void=()=>{};view.execute.mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve;}));
  confirmAndApply();
  expect(screen.getByRole("button", { name: "First title entfernen" })).toHaveProperty("disabled",true);
  expect(screen.queryByRole("button", { name: "Schließen" })).toBeNull();
  fireEvent.keyDown(screen.getByRole("dialog"),{key:"Escape"});
  expect(screen.getByRole("dialog")).toBeTruthy();expect(view.execute).toHaveBeenCalledOnce();
  await act(async()=>finish(true));await waitFor(()=>expect(screen.queryByRole("dialog")).toBeNull());
});
it("removal invalidates the selected plan and project changes clear the whole basket without writes", async () => {
  const view=setup();await collectBoth(view);await plan();
  fireEvent.click(screen.getByRole("button", { name: "Second title entfernen" }));
  await waitFor(()=>expect(screen.queryByRole("list", { name: "Geplanter Schriftwechsel" })).toBeNull());
  fireEvent.keyDown(screen.getByRole("dialog"),{key:"Escape"});
  await waitFor(()=>expect(screen.queryByRole("dialog")).toBeNull());
  view.change({projectGeneration:2});
  expect(screen.getByRole("button", {name:"Sammelwechsel (0) …"})).toHaveProperty("disabled",true);expect(view.execute).not.toHaveBeenCalled();
});
it("ignores a late plan after a project switch and reports invalid inventory without stale actions", async () => {
  const view=setup();await collectBoth(view);
  let finish:(value:unknown)=>void=()=>{};
  vi.mocked(engineCall).mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve;}));
  await choose("Sammel-Zielfamilie","JetBrains Mono");
  for (const s of fixture.sources) await choose(`Sammel-Zielschnitt für ${s.family} ${s.style}`,"Regular");
  fireEvent.click(screen.getByRole("button", {name:"Gemeinsamen Plan prüfen"}));view.change({projectGeneration:2});
  await act(async()=>finish({}));expect(screen.queryByRole("dialog")).toBeNull();expect(view.execute).not.toHaveBeenCalled();
});
it("dirty or busy contexts cannot collect targets", async () => {
  const view=setup();await openInspector();view.change({},12,true);
  expect(screen.getByRole("button", {name:"Für Sammelwechsel merken"})).toHaveProperty("disabled",true);
  view.change({busy:true});expect(screen.getByRole("button", {name:"Für Sammelwechsel merken"})).toHaveProperty("disabled",true);
});
