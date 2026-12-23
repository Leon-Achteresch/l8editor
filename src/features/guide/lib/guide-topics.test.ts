import { expect, it } from "vitest";
import { key, layer, TITLE, tree, world } from "../test/world";
import type { Guide } from "../types/guide";
import catalog from "../../../../src-tauri/engine/crates/engine/presets/motion.json";
import presetCards from "./guide-presets.json";
import { parseGuide } from "./guide-schema";
import { firstSteps, GUIDE_TOPICS } from "./guide-topics";

const recordings = import.meta.glob<{ recording: { type: string; name?: string; input?: unknown }[][] }>("/tests/agent-evals/tasks/*.json", { eager: true, import: "default" });

it("offers ten guides and the first steps for an open project", async () => {
  expect(GUIDE_TOPICS).toHaveLength(10);
  const guides: Record<string, Guide> = Object.fromEntries([["first-steps", firstSteps(world())], ...GUIDE_TOPICS.map((topic) => [topic.id, topic.build(world())])]);
  await expect(`${JSON.stringify(guides, null, 2)}\n`).toMatchFileSnapshot("../../../../tests/agent-evals/builtin-guides.json");
});

it("starts without a project or a layer by creating one", () => {
  for (const topic of GUIDE_TOPICS) {
    const empty = topic.build(world({ comp: null, selected: [], tree: null }));
    expect(empty.steps[0].done, topic.id).toEqual({ kind: "comp" });
    expect(empty.layer).toBeUndefined();
  }
  const base = world().comp;
  const bare = GUIDE_TOPICS[1].build(world({ comp: base && { ...base, layers: [] }, selected: [], tree: null }));
  expect(bare.steps[0].done).toEqual({ kind: "addLayer", layer: "text" });
});

it("uses the selected layer and fits very short compositions", () => {
  expect(GUIDE_TOPICS[1].build(world({ selected: [3] })).layer).toBe(3);
  expect(GUIDE_TOPICS[1].build(world({ selected: [] })).layer).toBe(TITLE);
  const base = world().comp;
  for (const duration of [0.5, 600]) {
    const short = world({ comp: base && { ...base, duration } });
    for (const topic of GUIDE_TOPICS) for (const { done } of topic.build(short).steps) {
      if ("at" in done) expect(done.at, topic.id).toBeLessThan(duration);
    }
  }
});

it("names the card people have to click", () => {
  const cards = new Map(catalog.presets.map(({ id, name }) => [id, name]));
  for (const directions of Object.values(presetCards)) for (const id of Object.values(directions)) expect(cards.has(id), id).toBe(true);
  for (const { steps } of [firstSteps(world()), ...GUIDE_TOPICS.map((topic) => topic.build(world()))]) for (const { text, done } of steps) {
    if (done.kind === "preset") expect(text).toContain(`„${cards.get(presetCards[done.preset][done.direction])}“`);
  }
});

function topic(id: string, changes: Parameters<typeof world>[0] = {}) {
  const found = GUIDE_TOPICS.find((candidate) => candidate.id === id);
  if (!found) throw new Error(id);
  return found.build(world(changes));
}

function goals(guide: Guide) {
  return guide.steps.map(({ done }) => "at" in done ? `${done.kind} ${done.at}${"value" in done ? ` ${done.value}` : ""}` : done.kind);
}

it("keeps the opacity a layer already has", () => {
  expect(goals(topic("fade-out", { tree: tree({ values: { opacity: 60 } }) }))[1]).toBe("keyframe 4.2 60");
  expect(goals(topic("fade-out", { tree: tree({ keys: { opacity: [key(0, 0), key(0.6, 80)] } }) }))[1]).toBe("keyframe 4.2 80");
});

it("fades in by hand only where a preset would hit another animation", () => {
  expect(goals(topic("fade-in"))).toEqual(["time 0", "preset", "play"]);
  expect(goals(topic("fade-in", { tree: tree({ keys: { opacity: [key(0, 0), key(0.6, 100)] } }) }))).toEqual(["time 0", "preset", "play"]);
  const fadesOut = tree({ keys: { opacity: [key(4, 70), key(4.9, 0)] } });
  expect(goals(topic("fade-in", { tree: fadesOut }))).toEqual(["time 0", "keyframe 0 0", "time 1", "keyframe 1 100", "time 0", "play"]);
});

it("moves inside the time in which the layer is visible", () => {
  const { comp } = world();
  const timing = { comp: comp && { ...comp, layers: [layer(TITLE, "Titel", "Text", { in: 2, out: 4 })] } };
  expect(goals(topic("fade-in", timing))).toEqual(["time 2", "preset", "time 0", "play"]);
  expect(goals(topic("grow", timing))[3]).toBe("time 2.8");
  const out = topic("fade-out", timing);
  expect(goals(out).slice(0, 4)).toEqual(["time 3.2", "keyframe 3.2 100", "time 3.9", "keyframe 3.9 0"]);
  expect(out.steps[2].anchor).toBe("timeline.ruler");
});

it("lets people select the layer first and then looks at it", () => {
  const guide = topic("fade-out", { selected: [], tree: null });
  expect(guide).toMatchObject({ layer: TITLE, provisional: true });
  expect(guide.steps[0]).toMatchObject({ text: "Klick in der Timeline auf die Ebene „Titel“.", done: { kind: "select" } });
  expect(topic("fade-out").provisional).toBeUndefined();
});

it("reads every recorded guide the same way the app does", () => {
  const inputs = Object.values(recordings).flatMap((task) => task.recording.flat()).filter((block) => block.name === "show_steps").map((block) => block.input);
  expect(inputs.length).toBeGreaterThanOrEqual(12);
  for (const input of inputs) expect(parseGuide(input)).not.toBeNull();
  expect(parseGuide({ title: "X", steps: [{ text: "Klick", anchor: ".app-header button", done: { kind: "play" } }] })).toBeNull();
  expect(parseGuide({ title: "X", steps: [{ text: "Klick", anchor: "preview.play", done: { kind: "dance" } }] })).toBeNull();
});
