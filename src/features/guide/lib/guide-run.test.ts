import { expect, it } from "vitest";
import type { Guide, GuideDraft, GuideGoal } from "../types/guide";
import type { GuideWorld } from "../types/guide-run";
import { BACKGROUND, key, layer, TITLE, tree, world } from "../test/world";
import { backRun, observeRun, skipRun, startRun } from "./guide-run";

function guide(...goals: GuideGoal[]): Guide {
  return { title: "Test", layer: "Titel", steps: goals.map((done, index) => ({ text: `Schritt ${index}`, anchor: "timeline.layer", done })) };
}

function begin(source: Guide, start = world()) {
  return startRun({ id: "g", source }, start);
}

const KEY_AT_START: GuideGoal = { kind: "keyframe", property: "position", at: 0, value: [-400] };
const TO_TWO: GuideGoal = { kind: "time", at: 2 };

it("skips what is already done and waits for the first open step", () => {
  const run = begin(guide({ kind: "select" }, { kind: "time", at: 0 }, TO_TWO, { kind: "play" }));
  expect(run).toMatchObject({ index: 2, marks: ["done", "done", "open", "open"], layer: TITLE, status: "running" });
});

it("moves on only when the project really changed", () => {
  const start = begin(guide(KEY_AT_START, TO_TWO, { kind: "play" }));
  expect(start.index).toBe(0);
  const wrong = observeRun(start, world({ tree: tree({ keys: { position: [key(0, [700, 540, 0])] } }) }));
  expect(wrong.index).toBe(0);
  const placed = tree({ keys: { position: [key(0, [-380, 540, 0])] } });
  const next = observeRun(wrong, world({ tree: placed }));
  expect(next.index).toBe(1);
  expect(observeRun(next, world({ tree: placed, time: 1.2 })).index).toBe(1);
  const played = observeRun(next, world({ tree: placed, time: 1.9, playing: true }));
  expect(played).toMatchObject({ status: "finished", marks: ["done", "done", "done"] });
});

it("returns to a step that undo removed", () => {
  const keyed = world({ tree: tree({ keys: { position: [key(0, [-400, 540, 0])] } }) });
  const run = observeRun(begin(guide(KEY_AT_START, TO_TWO)), keyed);
  expect(run.index).toBe(1);
  expect(observeRun(run, world())).toMatchObject({ index: 0, notice: "undone", marks: ["open", "open"] });
});

it("returns to the value when undo removed it together with its keyframe", () => {
  const source = guide({ kind: "value", property: "position", value: [-400] }, KEY_AT_START, TO_TWO);
  const placed = { values: { position: [-400, 540, 0] } };
  const typed = observeRun(begin(source), world({ tree: tree(placed) }));
  expect(typed.index).toBe(1);
  expect(observeRun(typed, world())).toMatchObject({ index: 0, notice: "undone" });
  const keyed = observeRun(typed, world({ tree: tree({ ...placed, keys: { position: [key(0, [-400, 540, 0])] } }) }));
  expect(keyed.index).toBe(2);
  expect(observeRun(keyed, world({ tree: tree(placed) }))).toMatchObject({ index: 1, notice: "undone" });
  expect(observeRun(keyed, world())).toMatchObject({ index: 0, notice: "undone", marks: ["open", "open", "open"] });
});

it("keeps a finished step while another layer is selected", () => {
  const keyed = world({ tree: tree({ keys: { position: [key(0, [-400, 540, 0])] } }) });
  const run = observeRun(begin(guide(KEY_AT_START, TO_TWO)), keyed);
  expect(observeRun(run, world({ selected: [BACKGROUND], tree: tree() })).index).toBe(1);
});

it("follows a layer the user adds and forgets it after undo", () => {
  const source: Guide = { title: "Text", steps: [
    { text: "Neu", anchor: "timeline.add.text", done: { kind: "addLayer", layer: "text" } },
    { text: "Text", anchor: "property.text", done: { kind: "text", text: "Sommer" } },
  ] };
  const before = world();
  const run = begin(source, before);
  const layers = [layer(9, "Text", "Text"), ...(before.comp?.layers ?? [])];
  const added = world({ comp: before.comp && { ...before.comp, layers }, selected: [9], tree: tree({ text: "Text" }) });
  const next = observeRun(run, added);
  expect(next).toMatchObject({ index: 1, layer: 9 });
  expect(observeRun(next, before)).toMatchObject({ index: 0, layer: TITLE, notice: "undone" });
  expect(observeRun(next, { ...added, tree: tree({ text: "Mein eigener Titel" }) }).status).toBe("finished");
});

it("does not take a wrong new layer for the wanted one", () => {
  const before = world();
  const run = begin({ title: "Text", steps: [{ text: "Neu", anchor: "timeline.add.text", done: { kind: "addLayer", layer: "text" } }] }, before);
  const layers = [layer(9, "Form", "Shape"), ...(before.comp?.layers ?? [])];
  expect(observeRun(run, world({ comp: before.comp && { ...before.comp, layers }, selected: [9] })).index).toBe(0);
});

it("shows an earlier step again without jumping ahead", () => {
  const run = begin(guide({ kind: "time", at: 0 }, TO_TWO));
  const back = observeRun(backRun(run), world());
  expect(back).toMatchObject({ index: 0, review: true });
  expect(skipRun(back, world())).toMatchObject({ index: 1, marks: ["done", "open"] });
  const moved = observeRun(back, world({ time: 3 }));
  expect(moved.review).toBe(false);
  expect(observeRun(moved, world()).index).toBe(1);
});

it("marks skipped steps and never returns to them", () => {
  const run = skipRun(begin(guide(KEY_AT_START, TO_TWO)), world());
  expect(run).toMatchObject({ index: 1, marks: ["skipped", "open"] });
  expect(observeRun(run, world({ tree: tree() })).index).toBe(1);
  expect(skipRun(run, world()).status).toBe("finished");
});

it("ends when another project opens, except while the guide opens one itself", () => {
  expect(observeRun(begin(guide(TO_TWO)), world({ epoch: 2 }))).toMatchObject({ status: "stopped", notice: "project" });
  const empty = world({ comp: null, selected: [], tree: null });
  const run = begin({ title: "Neu", steps: [{ text: "Projekt", anchor: "welcome.new", done: { kind: "comp" } }, { text: "Play", anchor: "preview.play", done: { kind: "play" } }] }, empty);
  expect(run.index).toBe(0);
  expect(observeRun(begin(guide({ kind: "comp", width: 1080, height: 1920 })), world({ epoch: 2 }))).toMatchObject({ status: "stopped", notice: "project" });
  const between = observeRun(run, { ...empty, epoch: 2 });
  expect(between).toMatchObject({ index: 0, status: "running" });
  expect(observeRun(between, world({ epoch: 2 }))).toMatchObject({ index: 1, status: "running" });
});

it("pauses in another composition instead of going back", () => {
  const start = world();
  const keyed = world({ tree: tree({ keys: { position: [key(0, [-400, 540, 0])] } }) });
  const run = observeRun(begin(guide(KEY_AT_START, TO_TWO)), keyed);
  const elsewhere = world({ comp: start.comp && { ...start.comp, id: 2, layers: [] }, comps: [1, 2], selected: [], tree: null, time: 2 });
  expect(observeRun(run, elsewhere)).toEqual(run);
  const closed = world({ comp: null, selected: [], tree: null });
  expect(observeRun(run, closed)).toEqual(run);
  expect(observeRun(run, { ...keyed, time: 2 }).status).toBe("finished");
});

it("recognizes presets, effects, values, timing and settings", () => {
  const met = (goal: GuideGoal, changes: Parameters<typeof world>[0]) => begin(guide(goal), world(changes)).status === "finished";
  const fade = tree({ keys: { opacity: [key(0, 0), key(0.6, 100)] } });
  expect(met({ kind: "preset", preset: "fade", direction: "in" }, { tree: fade })).toBe(true);
  expect(met({ kind: "preset", preset: "fade", direction: "out" }, { tree: fade })).toBe(false);
  expect(met({ kind: "preset", preset: "slide", direction: "in" }, { tree: fade })).toBe(false);
  const slide = tree({ keys: { position: [key(0, [-400, 540, 0]), key(0.8, [960, 540, 0])] } });
  expect(met({ kind: "preset", preset: "slide", direction: "in" }, { tree: slide })).toBe(true);
  expect(met({ kind: "effect", effect: "Drop Shadow" }, { tree: tree({ effects: ["Schlagschatten 2"] }) })).toBe(true);
  expect(met({ kind: "effect", effect: "drop shadow" }, { tree: tree({ effects: ["Schlagschatten"] }) })).toBe(true);
  expect(met({ kind: "effect", effect: "Glow" }, { tree: tree({ effects: ["Schlagschatten"] }) })).toBe(false);
  expect(met({ kind: "value", property: "opacity", value: [50] }, { tree: tree({ values: { opacity: 50 } }) })).toBe(true);
  expect(met({ kind: "value", property: "position", value: [2300] }, { tree: tree({ values: { position: [2500, 540, 0] } }) })).toBe(true);
  expect(met({ kind: "timing", start: 2 }, {})).toBe(false);
  expect(met({ kind: "comp", width: 1080, height: 1920 }, {})).toBe(false);
  expect(met({ kind: "comp", duration: 5 }, {})).toBe(true);
});

it("reads keyframe times of a layer that starts later", () => {
  const base = world().comp;
  const shifted = world({
    comp: base && { ...base, layers: [layer(TITLE, "Titel", "Text", { start: 2 })] },
    tree: tree({ keys: { rotation: [key(1, 360)] } }),
  });
  expect(begin(guide({ kind: "keyframe", property: "rotation", at: 3, value: [360] }), shifted).status).toBe("finished");
});

function withText(id: number, changes: Parameters<typeof world>[0] = {}) {
  const { comp } = world();
  return world({ comp: comp && { ...comp, layers: [layer(id, "Text", "Text"), ...(comp.layers ?? [])] }, selected: [id], ...changes });
}

it("keeps what was done on the first layer once a second one is added", () => {
  const faded = tree({ keys: { opacity: [key(0, 0), key(0.6, 100)] } });
  const source = guide({ kind: "preset", preset: "fade", direction: "in" }, { kind: "addLayer", layer: "text" }, { kind: "preset", preset: "pop", direction: "in" });
  const first = observeRun(begin(source), world({ tree: faded }));
  expect(first.index).toBe(1);
  const second = observeRun(first, withText(9));
  expect(second).toMatchObject({ index: 2, layer: 9, marks: ["done", "done", "open"] });
  expect(observeRun(second, world({ comp: withText(9).comp, tree: faded }))).toMatchObject({ index: 2, layer: 9 });
  expect(observeRun(second, withText(9))).toMatchObject({ index: 2, layer: 9 });
});

it("goes back over an added layer and a written text without losing either", () => {
  const source: Guide = { title: "Text", steps: [
    { text: "Neu", anchor: "timeline.add.text", done: { kind: "addLayer", layer: "text" } },
    { text: "Text", anchor: "property.text", done: { kind: "text", text: "Sommer" } },
    { text: "Zeit", anchor: "timeline.ruler", done: TO_TWO },
  ] };
  const plain = withText(9, { tree: tree({ text: "Text" }) });
  const written = withText(9, { tree: tree({ text: "Eigener Titel" }) });
  const run = observeRun(observeRun(begin(source), plain), written);
  expect(run).toMatchObject({ index: 2, layer: 9 });
  const text = observeRun(backRun(run), written);
  expect(text).toMatchObject({ index: 1, review: true, layer: 9 });
  const add = observeRun(backRun(text), written);
  expect(add).toMatchObject({ index: 0, review: true });
  const again = skipRun(skipRun(add, written), written);
  expect(again).toMatchObject({ index: 2, layer: 9, marks: ["done", "done", "open"] });
});

it("finds the added layer again after going further back", () => {
  const source: Guide = { title: "Zwei", layer: "Titel", steps: [
    { text: "Zeit", anchor: "timeline.ruler", done: TO_TWO },
    { text: "Neu", anchor: "timeline.add.text", done: { kind: "addLayer", layer: "text" } },
    { text: "Drehen", anchor: "property.rotation", done: { kind: "value", property: "rotation", value: [90] } },
  ] };
  const run = observeRun(observeRun(begin(source), world({ time: 2 })), withText(9, { time: 2 }));
  expect(run).toMatchObject({ index: 2, layer: 9 });
  const first = observeRun(backRun(backRun(run)), withText(9, { time: 0 }));
  expect(first).toMatchObject({ index: 0, layer: TITLE });
  expect(observeRun(first, withText(9, { time: 2 }))).toMatchObject({ index: 2, layer: 9 });
});

it("accepts a replacement for an added layer that was deleted", () => {
  const source: Guide = { title: "Text", steps: [
    { text: "Neu", anchor: "timeline.add.text", done: { kind: "addLayer", layer: "text" } },
    { text: "Zeit", anchor: "timeline.ruler", done: TO_TWO },
  ] };
  const back = observeRun(backRun(observeRun(begin(source), withText(9))), withText(9));
  expect(back).toMatchObject({ index: 0, review: true });
  const deleted = observeRun(back, world());
  expect(deleted).toMatchObject({ index: 0, review: false, notice: "undone" });
  expect(observeRun(deleted, withText(10))).toMatchObject({ index: 1, layer: 10 });
  expect(observeRun(deleted, withText(9))).toMatchObject({ index: 1, layer: 9 });
});

it("waits for small changes instead of taking them for done", () => {
  const met = (goal: GuideGoal, start: ReturnType<typeof world>, next: ReturnType<typeof world>) => {
    const run = begin(guide(goal), start);
    expect(run.index).toBe(0);
    return observeRun(run, next).status === "finished";
  };
  const opacity = (value: number) => world({ tree: tree({ values: { opacity: value } }) });
  expect(met({ kind: "value", property: "opacity", value: [96] }, opacity(100), opacity(99))).toBe(false);
  expect(met({ kind: "value", property: "opacity", value: [96] }, opacity(100), opacity(96))).toBe(true);
  expect(met({ kind: "time", at: 0.2 }, world(), world({ time: 0.1 }))).toBe(false);
  expect(met({ kind: "time", at: 0.2 }, world(), world({ time: 0.2 }))).toBe(true);
  const moved = (x: number, y: number) => world({ tree: tree({ values: { position: [x, y, 0] } }) });
  const across: GuideGoal = { kind: "value", property: "position", value: [1500, 474] };
  expect(met(across, moved(960, 473.62), moved(1500, 473.62))).toBe(true);
  expect(met(across, moved(960, 473.62), moved(1500, 480))).toBe(true);
  expect(met(across, moved(960, 473.62), moved(1000, 473.62))).toBe(false);
  const turned = (at: number) => world({ tree: tree({ keys: { rotation: [key(at, 90)] } }) });
  expect(met({ kind: "keyframe", property: "rotation", at: 0.4, value: [90] }, world(), turned(0))).toBe(false);
  expect(met({ kind: "keyframe", property: "rotation", at: 0.4, value: [90] }, world(), turned(0.4))).toBe(true);
});

it("ticks off only the panel that was opened", () => {
  const run = begin(guide({ kind: "open", anchor: "effects.motions" }, { kind: "open", anchor: "export.start" }));
  const next = observeRun(run, world({ opened: "effects.motions" }));
  expect(next.index).toBe(1);
  expect(observeRun(next, world({ opened: "effects.motions" })).index).toBe(1);
  expect(observeRun(next, world({ opened: "export.start" })).status).toBe("finished");
});

it("plans the rest anew once the first step shows the layer or the composition", () => {
  const source = (known: GuideWorld): GuideDraft => {
    const steps = [{ text: `${known.comp?.duration ?? 5} s`, anchor: "timeline.ruler" as const, done: { kind: "time" as const, at: (known.comp?.duration ?? 5) - 1 } }];
    if (!known.comp) return { title: "Neu", steps: [{ text: "Projekt", anchor: "welcome.new", done: { kind: "comp" } }, ...steps], provisional: true };
    if (!known.selected.length) return { title: "Neu", layer: TITLE, steps: [{ text: "Ebene", anchor: "timeline.layer", done: { kind: "select" } }, ...steps], provisional: true };
    return { title: "Neu", layer: TITLE, steps: [{ ...steps[0], text: `${known.tree ? "bekannt" : "unbekannt"}` }] };
  };
  const { comp } = world();
  const empty = startRun({ id: "g", source }, world({ comp: null, selected: [], tree: null }));
  const long = observeRun(empty, world({ epoch: 2, comp: comp && { ...comp, duration: 10 } }));
  expect(long).toMatchObject({ index: 1, epoch: 2, marks: ["done", "open"] });
  expect(long.guide.steps[1].done).toEqual({ kind: "time", at: 9 });
  const unselected = startRun({ id: "g", source }, world({ selected: [], tree: null }));
  expect(unselected).toMatchObject({ index: 0, layer: TITLE });
  expect(observeRun(unselected, world())).toMatchObject({ index: 1, layer: TITLE, guide: { steps: [{ text: "Ebene" }, { text: "bekannt" }] } });
});
