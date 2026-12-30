import type { StageObject } from "../../../types/stage-messages";

const MAX_TEXT = 160;
const CLEAR = new Set(["rgba(0, 0, 0, 0)", "transparent"]);

type Frame = { left: number; top: number; right: number; bottom: number };

const ownText = (element: Element) => [...element.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim());
const cut = (a: Frame, b: Frame): Frame => ({ left: Math.max(a.left, b.left), top: Math.max(a.top, b.top), right: Math.min(a.right, b.right), bottom: Math.min(a.bottom, b.bottom) });
const area = ({ left, top, right, bottom }: Frame) => Math.max(0, right - left) * Math.max(0, bottom - top);

function textFrame(element: Element): Frame {
  const range = document.createRange();
  range.selectNodeContents(element);
  return range.getBoundingClientRect();
}

function shownShare(element: Element, frame: Frame, root: Element): number {
  let window = frame;
  let opacity = 1;
  for (let parent: Element | null = element; parent; parent = parent.parentElement) {
    const style = getComputedStyle(parent);
    opacity *= style.visibility === "hidden" ? 0 : Number(style.opacity);
    if (parent !== element && style.overflow !== "visible") window = cut(window, parent.getBoundingClientRect());
    if (parent === root) break;
  }
  const whole = area(frame);
  return whole > 0 ? (area(window) / whole) * opacity : 0;
}

export function htmlLayout(markup: string, width: number, height: number): StageObject[] {
  const holder = document.createElement("div");
  holder.style.cssText = `position:absolute;left:0;top:0;width:${width}px;height:${height}px;overflow:hidden;font-family:Inter,sans-serif;line-height:1.2;visibility:visible`;
  holder.innerHTML = `<style>*,*::before,*::after{box-sizing:border-box}</style>${markup}`;
  document.body.append(holder);
  const origin = holder.getBoundingClientRect();
  const found = new Set<Element>();
  const objects: StageObject[] = [];
  for (const element of holder.querySelectorAll("*")) {
    if (element.tagName === "STYLE" || [...found].some((parent) => parent.contains(element))) continue;
    const named = element.getAttribute("data-name");
    const text = element.textContent?.replace(/\s+/g, " ").trim() ?? "";
    if (named === null && !(ownText(element) && text)) continue;
    found.add(element);
    const style = getComputedStyle(element);
    const hasBody = named !== null || !CLEAR.has(style.backgroundColor) || style.backgroundImage !== "none";
    const frame = hasBody ? element.getBoundingClientRect() : textFrame(element);
    objects.push({
      name: named ?? (text.slice(0, 40) || "HTML"),
      kind: "HTML",
      box: [frame.left - origin.left, frame.top - origin.top, frame.right - frame.left, frame.bottom - frame.top],
      world: [0, 0, 0],
      size: [0, 0, 0],
      distance: 0,
      visible: shownShare(element, frame, holder),
      ...(text ? { text: text.slice(0, MAX_TEXT) } : {}),
    });
  }
  holder.remove();
  return objects;
}
