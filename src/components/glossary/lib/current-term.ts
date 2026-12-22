const CONTROL = "input, textarea, [role=combobox], [role=switch], [role=checkbox], [role=slider]";
const LABEL_TERM = "span[data-term]";
const ROW_TERM = ":scope > span[data-term], :scope > span > span[data-term]";
const FIELD_ROW = ".property-label, .layer-property-cell";

export function termAtFocus(): HTMLElement | null {
  const focused = document.activeElement;
  if (!focused) return null;
  const own = focused.closest<HTMLElement>("[data-term]")
    ?? (focused.matches("button") ? focused.querySelector<HTMLElement>("[data-term]") : null);
  if (own || !focused.matches(CONTROL)) return own;
  return focused.closest("label")?.querySelector<HTMLElement>(LABEL_TERM)
    ?? focused.closest(FIELD_ROW)?.querySelector<HTMLElement>(ROW_TERM) ?? null;
}

export function explainInPlace(term: HTMLElement): void {
  term.blur();
  term.tabIndex = -1;
  term.addEventListener("blur", () => term.removeAttribute("tabindex"), { once: true });
  term.focus();
}

export function currentTermElement(): HTMLElement | null {
  return document.querySelector<HTMLElement>("[data-slot=tooltip-content] [data-term]") ?? termAtFocus();
}
