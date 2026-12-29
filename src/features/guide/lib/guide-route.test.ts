import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { GuideAnchor, GuideGoal } from "../types/guide";
import type { RouteContext } from "../types/guide-route";
import { around, placeCard, scrollEdge } from "./guide-placement";
import { routeTo, timeSpot } from "./guide-route";

const context: RouteContext = { layer: 7, selected: [7], playing: false, locked: false, open: true, duration: 4, time: 1 };
const BOX = { x: 100, y: 100, left: 100, top: 100, width: 200, height: 40, right: 300, bottom: 140, toJSON: () => ({}) };

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, "getClientRects").mockImplementation(function (this: HTMLElement) {
    return (this.closest("[data-gone]") ? [] : [BOX]) as unknown as DOMRectList;
  });
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(BOX);
});
afterEach(() => { vi.restoreAllMocks(); document.body.innerHTML = ""; });

function page(html: string) { document.body.innerHTML = html; }
function button(anchor: GuideAnchor, attributes = "") { return `<button data-guide="${anchor}" ${attributes}></button>`; }
function route(anchor: GuideAnchor, done: GuideGoal, changes: Partial<RouteContext> = {}) {
  const { anchor: found, reason } = routeTo({ text: "", anchor, done }, { ...context, ...changes });
  return `${reason} ${found}`;
}

const LAYERS = button("timeline.layers", `aria-selected="true"`);
const LAYER = button("timeline.layer", `data-guide-value="7"`);
const INSPECTOR = button("inspector.properties", `aria-selected="true"`) + button("inspector.transform", `aria-expanded="true"`);
const ROTATE: GuideGoal = { kind: "value", property: "rotation", value: [90] };

it("shows the way from tab to layer to the control", () => {
  page(button("timeline.layers", `aria-selected="false"`));
  expect(route("property.rotation", ROTATE)).toBe("open timeline.layers");
  page(LAYERS + LAYER);
  expect(route("property.rotation", ROTATE, { selected: [3] })).toBe("open timeline.layer");
  page(LAYERS + LAYER + button("inspector.properties", `aria-selected="false"`));
  expect(route("property.rotation", ROTATE)).toBe("open inspector.properties");
  page(LAYERS + LAYER + INSPECTOR + `<div data-guide="property.rotation"><input></div>`);
  expect(route("property.rotation", ROTATE)).toBe("target property.rotation");
});

it("opens a menu first and finds the entry inside it", () => {
  const add: GuideGoal = { kind: "addLayer", layer: "text" };
  page(button("timeline.add", `aria-expanded="false"`));
  expect(route("timeline.add.text", add)).toBe("open timeline.add");
  page(button("timeline.add", `aria-expanded="true"`) + `<div role="menu"><div data-guide="timeline.add.text"></div></div>`);
  expect(route("timeline.add.text", add)).toBe("target timeline.add.text");
});

it("clears obstacles before the step", () => {
  const rotation = LAYERS + LAYER + INSPECTOR + `<div data-guide="property.rotation"><input readonly></div>`;
  page(rotation + button("preview.play"));
  expect(route("property.rotation", ROTATE, { playing: true })).toBe("pause preview.play");
  expect(route("property.rotation", ROTATE)).toBe("wait property.rotation");
  page(rotation + button("timeline.layer.lock", `data-guide-value="7"`));
  expect(route("property.rotation", ROTATE, { locked: true })).toBe("unlock timeline.layer.lock");
  page(LAYERS + LAYER + `<div data-slot="dialog-content">${button("dialog.close")}</div>`);
  expect(route("timeline.layer", { kind: "select" })).toBe("dialog dialog.close");
});

it("sends people without a project to the start page", () => {
  page(button("welcome.new"));
  const add: GuideGoal = { kind: "addLayer", layer: "text" };
  expect(route("timeline.add.text", add, { open: false })).toBe("open welcome.new");
  page(button("preview.comp"));
  expect(route("timeline.add.text", add, { open: false })).toBe("open preview.comp");
  page(button("preview.comp") + `<div data-slot="dialog-content">${button("comp.create")}</div>`);
  expect(route("timeline.add.text", add, { open: false })).toBe("open comp.create");
});

it("reports a layer that is filtered out or deleted", () => {
  page(LAYERS);
  expect(route("property.rotation", ROTATE, { selected: [3] })).toBe("missing timeline.layer");
});

it("walks through a preset and an effect", () => {
  const library = LAYERS + LAYER + button("library.effects", `aria-selected="true"`);
  const preset: GuideGoal = { kind: "preset", preset: "pop", direction: "out" };
  const motions = library + button("effects.motions", `aria-pressed="true"`);
  page(motions + button("motion.card", `data-guide-value="popIn"`));
  expect(route("motion.card", preset)).toBe("missing motion.card");
  page(motions + button("motion.card", `data-guide-value="popIn"`) + button("motion.card", `data-guide-value="popOut"`));
  expect(route("motion.card", preset)).toBe("target motion.card");
  expect(routeTo({ text: "", anchor: "motion.card", done: preset }, context).element?.dataset.guideValue).toBe("popOut");
  page(motions + button("motion.card", `data-guide-value="popOut" aria-disabled="true"`) + button("timeline.layer.lock", `data-guide-value="7"`));
  expect(route("motion.card", preset, { locked: true })).toBe("unlock timeline.layer.lock");
  const effects = library + button("effects.effects", `aria-pressed="true"`) + `<label data-guide="effects.search"><input></label>`;
  const shadow: GuideGoal = { kind: "effect", effect: "Drop Shadow" };
  page(effects);
  expect(route("effects.search", shadow)).toBe("target effects.search");
  page(effects + button("effects.entry", `data-guide-value="Glow"`) + button("effects.entry", `data-guide-value="Drop Shadow"`));
  expect(route("effects.search", shadow)).toBe("open effects.entry");
  page(effects + button("effects.entry", `data-guide-value="Drop Shadow"`) + button("effects.apply", `data-guide-value="Drop Shadow"`));
  expect(route("effects.search", shadow)).toBe("confirm effects.apply");
});

it("points at the button that takes over a changed value", () => {
  const format: GuideGoal = { kind: "comp", width: 1080, height: 1920 };
  const settings = button("inspector.composition", `aria-selected="true"`) + `<label data-guide="comp.format"><button></button></label>`;
  page(settings + button("comp.apply", "disabled"));
  expect(route("comp.format", format)).toBe("target comp.format");
  page(settings + button("comp.apply"));
  expect(route("comp.format", format)).toBe("confirm comp.apply");
});

it("asks for the folder while the export cannot start", () => {
  const dialog = (start: string) => `<div data-slot="dialog-content">${button("export.folder")}${button("export.start", start)}</div>`;
  page(button("header.export") + dialog("disabled"));
  expect(route("export.start", { kind: "export" })).toBe("open export.folder");
  page(button("header.export") + dialog(""));
  expect(route("export.start", { kind: "export" })).toBe("target export.start");
});

it("asks to scroll when the control lies outside its panel", () => {
  page(`<div id="panel" style="overflow-y:auto">${button("preview.start")}</div>`);
  const panel = document.getElementById("panel");
  if (!panel) throw new Error("panel");
  Object.defineProperty(panel, "scrollHeight", { value: 900 });
  Object.defineProperty(panel, "clientHeight", { value: 100 });
  Object.defineProperty(panel, "getBoundingClientRect", { value: () => ({ ...BOX, y: 0, top: 0, bottom: 90, height: 90 }) });
  const hop = routeTo({ text: "", anchor: "preview.start", done: { kind: "time", at: 0 } }, context);
  expect(hop).toMatchObject({ reason: "scroll", direction: "down" });
  expect(scrollEdge({ x: 0, y: 0, width: 200, height: 90 }, "down")).toEqual({ x: 0, y: 58, width: 200, height: 32 });
});

it("marks the wanted time on the ruler", () => {
  page(`<div data-guide="timeline.ruler"><input></div>`);
  const hop = routeTo({ text: "", anchor: "timeline.ruler", done: { kind: "time", at: 2 } }, context);
  expect(hop.rect).toEqual({ x: 186, y: 100, width: 28, height: 40 });
  expect(hop.drag?.from.x).toBe(136);
  expect(timeSpot(BOX, 99, 4).x).toBe(286);
});

it("places the card next to the element and inside the window", () => {
  const card = { width: 300, height: 160 };
  const view = { width: 1000, height: 700 };
  const targets = [
    { x: 0, y: 0, width: 80, height: 30 }, { x: 920, y: 660, width: 80, height: 30 }, { x: 0, y: 300, width: 1000, height: 60 },
    { x: 400, y: 0, width: 200, height: 700 },
  ];
  for (const target of targets) {
    const place = placeCard(target, card, view);
    expect(place.x).toBeGreaterThanOrEqual(12);
    expect(place.y).toBeGreaterThanOrEqual(12);
    expect(place.x + card.width).toBeLessThanOrEqual(988);
    expect(place.y + card.height).toBeLessThanOrEqual(688);
    const covers = place.x < target.x + target.width && place.x + card.width > target.x && place.y < target.y + target.height && place.y + card.height > target.y;
    expect(covers).toBe(false);
  }
  expect(placeCard(null, card, view)).toEqual({ x: 350, y: 528 });
});

it("keeps the card off an open list", () => {
  const field = { x: 1139, y: 121, width: 286, height: 32 };
  const list = { x: 1215, y: 153, width: 206, height: 207 };
  const place = placeCard(around([field, list]), { width: 300, height: 136 }, { width: 1440, height: 938 });
  expect(place.x + 300 <= list.x || place.y >= list.y + list.height || place.y + 136 <= field.y).toBe(true);
  expect(around([])).toBeNull();
});

it("keeps the card off the field that is being typed into", () => {
  const field = { ...BOX, y: 160, top: 160, height: 160, bottom: 320 };
  page(LAYERS + LAYER + button("inspector.properties", `aria-selected="true"`) + button("inspector.text", `aria-expanded="true"`)
    + `<form data-editor-draft-dirty><div data-guide="property.text"><textarea></textarea></div>${button("property.text.apply")}</form>`);
  vi.mocked(HTMLElement.prototype.getBoundingClientRect).mockImplementation(function (this: HTMLElement) { return this.dataset.guide === "property.text" ? field : BOX; });
  const hop = routeTo({ text: "", anchor: "property.text", done: { kind: "text", text: "Neu" } }, context);
  expect(hop).toMatchObject({ reason: "confirm", anchor: "property.text.apply", lists: [{ y: 160, height: 160 }] });
  const place = placeCard(around([BOX, ...hop.lists ?? []]), { width: 300, height: 136 }, { width: 1440, height: 938 });
  expect(place.y >= field.bottom || place.y + 136 <= field.top || place.x >= field.right || place.x + 300 <= field.left).toBe(true);
});
