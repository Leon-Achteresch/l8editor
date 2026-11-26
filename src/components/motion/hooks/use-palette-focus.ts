import type { RefObject } from "react";
import { useEffect } from "react";

export function usePaletteFocus(open: boolean, panelRef: RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement;
    const keepFocus = (event: KeyboardEvent) => {
      if (event.key !== "Tab" || event.defaultPrevented) return;
      const elements = Array.from(
        panelRef.current?.querySelectorAll<HTMLElement>(
          'input,button:not([disabled]):not([tabindex="-1"]),[tabindex="0"]',
        ) ?? [],
      );
      const first = elements[0];
      const last = elements.at(-1);
      if (
        event.shiftKey &&
        (document.activeElement === first || !panelRef.current?.contains(document.activeElement))
      ) {
        event.preventDefault();
        last?.focus();
      } else if (
        !event.shiftKey &&
        (document.activeElement === last || !panelRef.current?.contains(document.activeElement))
      ) {
        event.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener("keydown", keepFocus);
    return () => {
      document.removeEventListener("keydown", keepFocus);
      if (
        previous instanceof HTMLElement &&
        previous.isConnected &&
        (document.activeElement === document.body ||
          panelRef.current?.contains(document.activeElement))
      )
        previous.focus();
    };
  }, [open, panelRef]);
}
