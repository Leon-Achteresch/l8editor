import type { CommandPaletteFooterProps } from "../types/command-palette-parts";

export function CommandPaletteFooter({ count, scoped }: CommandPaletteFooterProps) {
  return <footer className="command-palette-footer">
    <span><kbd>↑</kbd><kbd>↓</kbd>Auswählen</span>
    <span><kbd>↵</kbd>Ausführen</span>
    {scoped && <span><kbd>Tab</kbd>Bereich</span>}
    <output aria-live="polite">{count === 1 ? "1 Treffer" : `${count} Treffer`}</output>
  </footer>;
}
