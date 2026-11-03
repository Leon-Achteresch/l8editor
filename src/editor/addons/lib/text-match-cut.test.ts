import { describe, expect, it } from "vitest";
import { createMatchCutPlan } from "./text-match-cut-plan";
import { matchCutBatch } from "./text-match-cut-batch";
import { DEFAULT_MATCH_CUT_SETTINGS, MATCH_CUT_FORMATS, MATCH_CUT_STYLES, textMatchCutSchema } from "./text-match-cut-settings";

const measure = (text: string, _font: string, size: number) => Array.from(text).length * size * 0.6;

describe("text match cut", () => {
  it.each(MATCH_CUT_FORMATS)("keeps every cut on a frame boundary and covers $value without gaps", (format) => {
    const plan = createMatchCutPlan({ ...DEFAULT_MATCH_CUT_SETTINGS, format: format.value, cutsPerSecond: 12 }, measure);
    expect([plan.width, plan.height]).toEqual([format.width, format.height]);
    expect(plan.scenes).toHaveLength(36);
    expect(plan.scenes[0].start).toBe(0);
    expect(plan.scenes.at(-1)?.end).toBe(3);
    for (const [index, scene] of plan.scenes.entries()) {
      expect(scene.end).toBeGreaterThan(scene.start);
      expect(scene.start * plan.frameRate).toBeCloseTo(Math.round(scene.start * plan.frameRate));
      if (index) expect(scene.start).toBe(plan.scenes[index - 1].end);
    }
  });

  it.each(MATCH_CUT_STYLES)("anchors the focal text in $label while surrounding excerpts change", (style) => {
    const plan = createMatchCutPlan({ ...DEFAULT_MATCH_CUT_SETTINGS, style: style.value, text: "Neue Möglichkeiten" }, measure);
    for (const scene of plan.scenes) {
      const line = scene.lines[4];
      const prefix = line.slice(0, line.indexOf(plan.settings.text));
      expect(scene.x + measure(prefix, scene.font, scene.size) + measure(plan.settings.text, scene.font, scene.size) / 2).toBeCloseTo(plan.width / 2);
      expect(scene.y + 4 * scene.leading - scene.size * .32).toBeCloseTo(plan.height / 2);
      expect(scene.font).toBe(style.font);
      expect(scene.lines.every((line) => measure(line, scene.font, scene.size) < plan.width - scene.x + scene.size)).toBe(true);
    }
    expect(plan.scenes[0].lines).not.toEqual(plan.scenes[1].lines);
  });

  it("fits long Unicode phrases inside the safe area", () => {
    const plan = createMatchCutPlan({ ...DEFAULT_MATCH_CUT_SETTINGS, text: "Überraschende Möglichkeiten für unsere Welt" }, measure);
    expect(plan.scenes.every((scene) => scene.highlightWidth < plan.width * .8)).toBe(true);
  });

  it.each([
    { text: "  " }, { text: "Hello\nworld" }, { text: "x".repeat(49) }, { duration: 0 },
    { duration: 9 }, { duration: 1.5 }, { cutsPerSecond: 2 }, { cutsPerSecond: Infinity },
    { format: "unknown" }, { style: "unknown" }, { highlight: "url(example)" },
  ])("rejects invalid settings %j before creating commands", (input) => {
    expect(textMatchCutSchema.safeParse({ ...DEFAULT_MATCH_CUT_SETTINGS, ...input }).success).toBe(false);
  });

  it("creates a new opaque composition with timed editable layers in one atomic undo step", () => {
    const plan = createMatchCutPlan(DEFAULT_MATCH_CUT_SETTINGS, measure);
    const batch = matchCutBatch(plan);
    expect(batch.atomic).toBe(true);
    expect(batch.steps[0]).toEqual({ command: "comp.new", params: expect.objectContaining({ width: 1080, height: 1920, duration: 3, frameRate: 30 }) });
    expect(batch.steps[2]).toEqual({ command: "layer.newSolid", params: expect.objectContaining({ name: "Papier", width: 1080, height: 1920 }) });
    expect(batch.steps.filter((step) => step.command === "layer.newText")).toHaveLength(plan.scenes.length);
    expect(batch.steps.filter((step) => step.command === "layer.timing")).toHaveLength(plan.scenes.length * 2);
    for (const [index, step] of batch.steps.entries()) {
      const layer = step.params.layer;
      if (typeof layer !== "string") continue;
      const ref = Number(layer.match(/^\$(\d+)\.layer$/)?.[1]);
      expect(ref).toBeGreaterThan(0);
      expect(ref).toBeLessThanOrEqual(index);
      expect(batch.steps[ref - 1].command).toMatch(/^layer\.new(Text|Solid)$/);
    }
    expect(batch.steps.every((step) => !step.command.startsWith("file.") && !step.command.startsWith("renderQueue."))).toBe(true);
  });
});

it.each(["🌿", "e\u0301", "👨‍👩‍👧‍👦"])("counts the 48-character limit as visible characters for %s", (character) => {
  expect(textMatchCutSchema.safeParse({ ...DEFAULT_MATCH_CUT_SETTINGS, text: character.repeat(48) }).success).toBe(true);
  expect(textMatchCutSchema.safeParse({ ...DEFAULT_MATCH_CUT_SETTINGS, text: character.repeat(49) }).success).toBe(false);
});
