export const OPEN_OVERLAY = '[role="dialog"], dialog[open], [role="alertdialog"]:not(.studio-approval), [role="menu"], [role="listbox"]';

export function matchesPaletteShortcut(event: KeyboardEvent, shortcut: string): boolean {
  const parts = shortcut.toLowerCase().split("+");
  return Boolean(shortcut) && (event.metaKey || event.ctrlKey) && !event.altKey
    && event.shiftKey === (parts.includes("shift") || parts.at(-1) === "?") && event.key.toLowerCase() === parts.at(-1);
}
