import type { GuideAnchor } from "../types/guide";
import type { GuideHop, GuideRect, OffscreenPart } from "../types/guide-route";
import { anchorInfo } from "./guide-anchors";

const OPEN_DIALOG = "[data-slot=dialog-content],[data-slot=alert-dialog-content]";
const OPEN_LIST = "[role=menu][data-state=open],[role=listbox][data-state=open]";
const CHAT = ".ai-chat:not([hidden])";
const PROBE_STEP = 6;
const CLIPPING = /auto|scroll|hidden|clip/;

function contents(element: HTMLElement) {
  const range = document.createRange();
  range.selectNodeContents(element);
  return range;
}

function hasNoBox(element: HTMLElement) {
  return getComputedStyle(element).display === "contents";
}

function isUnderChat(element: HTMLElement) {
  if (!document.querySelector(CHAT) || element.closest(CHAT)) return false;
  const rect = rectOf(element);
  if (offscreen(element, rect)) return false;
  return Boolean(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)?.closest(CHAT));
}

function isShown(element: HTMLElement) {
  if (element.closest("[inert],[hidden]")) return false;
  return element.getClientRects().length > 0 || (hasNoBox(element) && contents(element).getClientRects().length > 0);
}

export function findAnchor(anchor: GuideAnchor, layer: number | null, value?: string): HTMLElement | null {
  const wanted = anchorInfo(anchor).scope === "layer" ? String(layer) : value;
  const candidates = document.querySelectorAll<HTMLElement>(`[data-guide="${anchor}"]`);
  return [...candidates].find((element) => (wanted === undefined || element.dataset.guideValue === wanted) && isShown(element) && !isUnderChat(element)) ?? null;
}

export function isPressed(element: HTMLElement) {
  return ["aria-expanded", "aria-selected", "aria-pressed"].some((state) => element.getAttribute(state) === "true");
}

export function isDisabled(element: HTMLElement) {
  if (element.matches(":disabled,[aria-disabled=true]")) return true;
  const fields = [...element.querySelectorAll<HTMLInputElement>("input,textarea,button")];
  return fields.length > 0 && fields.every((field) => field.disabled || field.readOnly);
}

export function hasDraft(element: HTMLElement) {
  return element.closest("form")?.hasAttribute("data-editor-draft-dirty") ?? false;
}

export function coveringDialog(element: HTMLElement | null) {
  const dialog = [...document.querySelectorAll<HTMLElement>(OPEN_DIALOG)].at(-1);
  return dialog && !(element && dialog.contains(element)) ? dialog : null;
}

export function rectOf(element: HTMLElement): GuideRect {
  const { x, y, width, height } = (hasNoBox(element) ? contents(element) : element).getBoundingClientRect();
  return { x, y, width, height };
}

function sideScroller(element: HTMLElement) {
  for (let container = element.parentElement; container; container = container.parentElement) {
    if (CLIPPING.test(getComputedStyle(container).overflowX) && container.scrollWidth > container.clientWidth + 1) return container;
  }
  return null;
}

export function pinnedOver(element: HTMLElement, { x, y, width, height }: GuideRect): OffscreenPart | null {
  const container = sideScroller(element);
  if (!container) return null;
  const hit = document.elementFromPoint(x + width / 2, y + height / 2);
  return hit !== null && !element.contains(hit) && container.contains(hit) ? { container, direction: "left" } : null;
}

function freeCenter(element: HTMLElement, box: GuideRect, y: number) {
  const free: number[] = [];
  for (let x = box.x + PROBE_STEP; x < box.x + box.width; x += PROBE_STEP) {
    if (element.contains(document.elementFromPoint(x, y))) free.push(x);
  }
  return free.length ? (free[0] + free[free.length - 1]) / 2 : box.x + box.width / 2;
}

export function scrollThere({ element, container, wanted }: GuideHop) {
  if (!element || !container || !wanted) return;
  const box = rectOf(container);
  container.scrollBy({
    left: wanted.x + wanted.width / 2 - freeCenter(element, box, wanted.y + wanted.height / 2),
    top: wanted.y + wanted.height / 2 - box.y - box.height / 2,
    behavior: "smooth",
  });
}

export function openLists(): GuideRect[] {
  return [...document.querySelectorAll<HTMLElement>(OPEN_LIST)].filter(isShown).map(rectOf);
}

export function offscreen(element: HTMLElement, { x, y, width, height }: GuideRect): OffscreenPart | null {
  const centerX = x + width / 2;
  const centerY = y + height / 2;
  for (let container = element.parentElement; container; container = container.parentElement) {
    const style = getComputedStyle(container);
    if (!CLIPPING.test(style.overflowX + style.overflowY)) continue;
    const box = container.getBoundingClientRect();
    const scrollsY = container.scrollHeight > container.clientHeight + 1;
    const scrollsX = container.scrollWidth > container.clientWidth + 1;
    if (scrollsY && centerY < box.top) return { container, direction: "up" };
    if (scrollsY && centerY > box.bottom) return { container, direction: "down" };
    if (scrollsX && centerX < box.left) return { container, direction: "left" };
    if (scrollsX && centerX > box.right) return { container, direction: "right" };
  }
  return null;
}
