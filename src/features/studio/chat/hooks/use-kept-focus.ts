import { useEffect, useRef } from "react";
import type { FocusEvent, MouseEvent, RefObject } from "react";
import { focusIsLost } from "../lib/focus-is-lost";

const PANEL = "[role=dialog]";
const WATCHED: MutationObserverInit = { childList: true, subtree: true, attributes: true, attributeFilter: ["disabled"] };

function isGone(element: HTMLElement) {
  return (!element.isConnected && focusIsLost()) || (element.matches(":disabled") && (focusIsLost() || document.activeElement === element));
}

export function useKeptFocus(input: RefObject<HTMLTextAreaElement | null>) {
  const observer = useRef<MutationObserver | null>(null);
  useEffect(() => () => observer.current?.disconnect(), []);

  function onFocus({ target, currentTarget }: FocusEvent<HTMLElement>) {
    observer.current?.disconnect();
    const panel = currentTarget.contains(target) ? null : target.closest<HTMLElement>(PANEL);
    const area = currentTarget.contains(target) ? currentTarget : panel;
    if (!area) return;
    observer.current = new MutationObserver(() => { if (isGone(target)) (panel ?? input.current)?.focus({ preventScroll: true }); });
    observer.current.observe(area, WATCHED);
  }

  function onBlur() {
    observer.current?.disconnect();
  }

  function onClick({ target }: MouseEvent<HTMLElement>) {
    if (focusIsLost() && target instanceof Element) target.closest("button")?.focus({ preventScroll: true });
  }

  return { onFocus, onBlur, onClick };
}
