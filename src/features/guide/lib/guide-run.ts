import type { Guide, GuideDraft } from "../types/guide";
import type { GuideRequest, GuideRun, GuideWorld, StepMark, StepOrigin } from "../types/guide-run";
import { goalMet, isLasting, newLayer } from "./guide-goals";
import { atKeyTime, guideProperty, numbers, textOf } from "./guide-values";

const SETTLED: readonly StepMark[] = ["done", "helped"];

function wantedLayer(guide: Guide, world: GuideWorld): number | null {
  const layers = world.comp?.layers ?? [];
  const byId = layers.find((layer) => String(layer.id) === String(guide.layer).trim());
  return (byId ?? layers.find((layer) => layer.name === guide.layer))?.id ?? null;
}

function compRef({ comp }: GuideWorld) {
  return comp && { id: comp.id, name: comp.name };
}

export function isElsewhere(run: GuideRun, world: GuideWorld) {
  return run.comp !== null && world.comp?.id !== run.comp.id && world.comps.includes(run.comp.id);
}

export function startRun({ id, source }: GuideRequest, world: GuideWorld): GuideRun {
  const { provisional, ...guide }: GuideDraft = typeof source === "function" ? source(world) : source;
  const layer = guide.layer === undefined ? world.selected[0] ?? null : wantedLayer(guide, world);
  return observeRun({
    id, guide, rebuild: provisional && typeof source === "function" ? source : null, index: 0, marks: guide.steps.map(() => "open"), layer, layers: [layer],
    known: world.comp?.layers.map((known) => known.id) ?? [], created: {}, origins: {}, epoch: world.epoch, comp: compRef(world),
    review: false, helping: false, status: "running", notice: null,
  }, world);
}

function goTo(run: GuideRun, index: number, layer: number | null): GuideRun {
  const layers = [...run.layers.slice(0, index), layer, ...run.layers.slice(index + 1)];
  return { ...run, index, layer, layers, helping: false, notice: null };
}

function rebuilt(run: GuideRun, build: (world: GuideWorld) => GuideDraft, world: GuideWorld): GuideRun {
  const { title, layer, steps } = build(world);
  return startRun({ id: run.id, source: { title, layer, steps: [run.guide.steps[0], ...steps] } }, world);
}

function advance(run: GuideRun, mark: StepMark, world: GuideWorld): GuideRun {
  if (run.rebuild && run.index === 0 && mark !== "skipped") return rebuilt(run, run.rebuild, world);
  const { done } = run.guide.steps[run.index];
  const added = done.kind === "addLayer" ? run.created[run.index] ?? newLayer(world, run.known, done.layer)?.id ?? null : null;
  const layer = added ?? (done.kind === "addLayer" && mark === "skipped" ? world.selected[0] ?? run.layer : run.layer);
  const index = run.index + 1;
  return {
    ...goTo(run, index, layer), review: false,
    marks: run.marks.map((current, step) => step === run.index ? mark : current),
    known: added === null ? run.known : [...run.known, added],
    created: added === null ? run.created : { ...run.created, [run.index]: added },
    status: index === run.guide.steps.length ? "finished" : "running",
  };
}

function stepMet(run: GuideRun, step: number, world: GuideWorld): boolean | null {
  const created = run.created[step];
  if (created !== undefined) return world.comp?.layers.some((layer) => layer.id === created) ?? false;
  return goalMet(run.guide.steps[step].done, world, { layer: run.layers[step] ?? null, known: run.known, origin: run.origins[step] ?? null });
}

function preparesKeyframe(run: GuideRun, step: number, world: GuideWorld) {
  const { done } = run.guide.steps[step];
  const next = run.guide.steps[step + 1]?.done;
  return done.kind === "value" && next?.kind === "keyframe" && next.property === done.property
    && atKeyTime(world.time, next.at) && stepMet(run, step + 1, world) === false;
}

function isBroken(run: GuideRun, step: number, world: GuideWorld) {
  if (step === run.index) return run.created[step] !== undefined && !stepMet(run, step, world);
  if (step > run.index || !SETTLED.includes(run.marks[step])) return false;
  const needed = isLasting(run.guide.steps[step].done) || preparesKeyframe(run, step, world);
  return needed && stepMet(run, step, world) === false;
}

function before<T>(record: Record<number, T>, index: number): Record<number, T> {
  return Object.fromEntries(Object.entries(record).filter(([step]) => Number(step) < index));
}

function rewind(run: GuideRun, index: number): GuideRun {
  const created = before(run.created, index);
  const forgotten = Object.values(run.created).filter((id) => !Object.values(created).includes(id));
  return {
    ...goTo(run, index, run.layers[index] ?? null), created, origins: before(run.origins, index), review: false, notice: "undone",
    layers: run.layers.slice(0, index + 1),
    marks: run.marks.map((mark, step) => step >= index ? "open" : mark),
    known: run.known.filter((id) => !forgotten.includes(id)),
  };
}

function followProject(run: GuideRun, world: GuideWorld): GuideRun {
  if (world.epoch === run.epoch) return run;
  const opensProject = run.comp === null && run.guide.steps[run.index].done.kind === "comp";
  return opensProject ? { ...run, epoch: world.epoch, known: [], layer: null, layers: run.layers.map(() => null) } : { ...run, status: "stopped", notice: "project" };
}

function originOf(run: GuideRun, world: GuideWorld): StepOrigin {
  const { done } = run.guide.steps[run.index];
  const known = run.origins[run.index] ?? { time: world.time, text: null, value: null };
  if (done.kind === "text") return { ...known, text: known.text ?? textOf(guideProperty(world, run, "text")) };
  if (done.kind !== "value" && done.kind !== "keyframe") return known;
  const previous = run.guide.steps[run.index - 1]?.done;
  if (done.kind === "keyframe" && previous?.kind === "value" && previous.property === done.property) return known;
  const property = known.value ? null : guideProperty(world, run, done.property);
  return property ? { ...known, value: numbers(property.value) } : known;
}

function withOrigin(run: GuideRun, world: GuideWorld): GuideRun {
  const known = run.origins[run.index];
  const origin = originOf(run, world);
  const same = known && known.text === origin.text && known.value === origin.value;
  return same ? run : { ...run, origins: { ...run.origins, [run.index]: origin } };
}

export function observeRun(current: GuideRun, world: GuideWorld): GuideRun {
  if (current.status !== "running") return current;
  let run = followProject(current, world);
  if (run.status !== "running" || isElsewhere(run, world)) return run;
  if (world.comp?.id !== run.comp?.id) run = { ...run, comp: compRef(world) };
  const broken = run.marks.findIndex((_, step) => isBroken(run, step, world));
  if (broken >= 0) run = rewind(run, broken);
  while (run.status === "running") {
    run = withOrigin(run, world);
    const met = stepMet(run, run.index, world);
    if (run.review && met === false) return { ...run, review: false };
    if (run.review || !met) return run;
    run = advance(run, run.helping ? "helped" : "done", world);
  }
  return run;
}

export function backRun(run: GuideRun): GuideRun {
  if (run.index === 0 || run.status === "stopped") return run;
  const index = run.index - 1;
  return { ...goTo(run, index, run.layers[index] ?? null), status: "running", review: true };
}

function forward(run: GuideRun): GuideRun {
  const index = run.index + 1;
  if (index === run.guide.steps.length) return { ...run, index, review: false, status: "finished" };
  return { ...goTo(run, index, run.layers[index] ?? run.layer), review: run.marks[index] !== "open" };
}

export function skipRun(run: GuideRun, world: GuideWorld): GuideRun {
  if (run.status !== "running") return run;
  const reviewed = run.review && run.marks[run.index] !== "open";
  const next = reviewed ? forward(run) : advance(run, "skipped", world);
  return next.status === "running" ? observeRun(next, world) : next;
}
