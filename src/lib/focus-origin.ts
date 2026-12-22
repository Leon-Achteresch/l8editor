export function focusOrigin(): HTMLElement | null {
  const active = document.activeElement;
  const menu = active?.closest("[role=menu]");
  const origin = menu ? document.getElementById(menu.getAttribute("aria-labelledby") ?? "") : active;
  return origin instanceof HTMLElement && origin !== document.body ? origin : null;
}
