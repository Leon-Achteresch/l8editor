import type { GuideAnchor, GuideStep } from "../types/guide";
import type { GuideHop, GuideRect, HopReason, RouteContext } from "../types/guide-route";
import { anchorInfo } from "./guide-anchors";
import presetCards from "./guide-presets.json";
import { coveringDialog, findAnchor, hasDraft, isDisabled, isPressed, offscreen, pinnedOver, rectOf } from "./guide-dom";

const SPOT_WIDTH = 28;
const WAYS_TO_COMP: readonly GuideAnchor[] = ["comp.create", "welcome.new", "preview.comp"];

function requirements(anchor: GuideAnchor): GuideAnchor[] {
  const { via } = anchorInfo(anchor);
  return [...new Set(via.flatMap((opener) => [...requirements(opener), opener]))];
}

function isOpen(anchor: GuideAnchor, element: HTMLElement | null, context: RouteContext) {
  const { opens } = anchorInfo(anchor);
  if (opens) return findAnchor(opens, context.layer) !== null;
  if (anchor === "timeline.layer") return context.layer !== null && context.selected[0] === context.layer;
  return element !== null && isPressed(element);
}

function goalTime(step: GuideStep) {
  if (step.done.kind === "time") return step.done.at;
  if (step.done.kind === "timing") return step.anchor === "timeline.layer.end" ? step.done.end : step.done.start;
}

export function timeSpot(rect: GuideRect, at: number, duration: number): GuideRect {
  const x = rect.x + rect.width * Math.min(1, Math.max(0, at / Math.max(duration, 0.001)));
  return { x: x - SPOT_WIDTH / 2, y: rect.y, width: SPOT_WIDTH, height: rect.height };
}

function arrive(anchor: GuideAnchor, element: HTMLElement | null, reason: HopReason, context: RouteContext, value?: string, spot?: GuideRect): GuideHop {
  if (!element) {
    const start = context.open ? undefined : WAYS_TO_COMP.find((way) => findAnchor(way, null));
    if (start && start !== anchor) return arrive(start, findAnchor(start, null), "open", { ...context, open: true });
    return { anchor, reason: "missing", element: null, rect: null, value };
  }
  if (coveringDialog(element)) {
    const close = findAnchor("dialog.close", null);
    return { anchor: "dialog.close", reason: "dialog", element: close, rect: close && rectOf(close) };
  }
  if (isDisabled(element)) {
    const { needs } = anchorInfo(anchor);
    const needed = needs ? findAnchor(needs, context.layer) : null;
    if (needs && needed && !isDisabled(needed)) return arrive(needs, needed, "open", context);
    const lock = context.locked && anchor !== "timeline.layer.lock" ? findAnchor("timeline.layer.lock", context.layer) : null;
    return lock ? arrive("timeline.layer.lock", lock, "unlock", context) : { anchor, reason: "wait", element, rect: rectOf(element), value };
  }
  const rect = spot ?? rectOf(element);
  const hidden = offscreen(element, rect) ?? (spot && pinnedOver(element, spot));
  if (hidden) return { anchor, reason: "scroll", element, rect: rectOf(hidden.container), wanted: rect, value, ...hidden };
  return { anchor, reason, element, rect, value, draft: hasDraft(element) };
}

function timeHop(step: GuideStep, context: RouteContext): GuideHop {
  const element = findAnchor(step.anchor, context.layer);
  const at = goalTime(step);
  if (!element || at === undefined) return arrive(step.anchor, element, "target", context);
  const track = rectOf(element.closest<HTMLElement>("[data-guide-track]") ?? element);
  const spot = timeSpot(track, at, context.duration);
  const timing = step.done.kind === "timing";
  const from = timing ? rectOf(element) : timeSpot(track, context.time, context.duration);
  const hop = arrive(step.anchor, element, "target", context, undefined, timing ? undefined : spot);
  const visible = !offscreen(element, from) && !pinnedOver(element, from);
  return hop.reason === "target" && visible ? { ...hop, drag: { from, to: spot } } : hop;
}

function presetHop({ anchor, done }: GuideStep, context: RouteContext): GuideHop | null {
  if (anchor !== "motion.card" || done.kind !== "preset") return null;
  const card = presetCards[done.preset][done.direction];
  return arrive(anchor, findAnchor(anchor, null, card), "target", context, card);
}

function effectHop(step: GuideStep, context: RouteContext): GuideHop | null {
  if (step.done.kind !== "effect") return null;
  const { effect } = step.done;
  const apply = findAnchor("effects.apply", null, effect);
  if (apply) return arrive("effects.apply", apply, "confirm", context, effect);
  const entry = findAnchor("effects.entry", null, effect);
  return entry && !offscreen(entry, rectOf(entry)) ? arrive("effects.entry", entry, "open", context, effect) : null;
}

function confirmHop(step: GuideStep, context: RouteContext): GuideHop | null {
  const { confirm } = anchorInfo(step.anchor);
  const element = confirm ? findAnchor(confirm, context.layer) : null;
  if (!confirm || !element || isDisabled(element)) return null;
  const pending = confirm === "comp.apply" || hasDraft(element);
  if (!pending) return null;
  const field = findAnchor(step.anchor, context.layer);
  return { ...arrive(confirm, element, "confirm", context), lists: field ? [rectOf(field)] : [] };
}

export function routeTo(step: GuideStep, context: RouteContext): GuideHop {
  if (context.playing && step.done.kind !== "play") {
    const pause = findAnchor("preview.play", null);
    return arrive("preview.play", pause, "pause", context);
  }
  for (const opener of requirements(step.anchor)) {
    const element = findAnchor(opener, context.layer);
    if (!isOpen(opener, element, context)) return arrive(opener, element, opener === step.anchor ? "target" : "open", context);
  }
  const shortcut = presetHop(step, context) ?? effectHop(step, context) ?? confirmHop(step, context);
  if (shortcut) return shortcut;
  return anchorInfo(step.anchor).gesture === "time" ? timeHop(step, context) : arrive(step.anchor, findAnchor(step.anchor, context.layer), "target", context);
}
