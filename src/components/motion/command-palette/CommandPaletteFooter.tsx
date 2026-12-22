import type { CommandPaletteFooterProps } from "../types/command-palette-parts";

export function CommandPaletteFooter({ count, readOnly, tabHint }: CommandPaletteFooterProps) {
  return <footer className="command-palette-footer">
    {count > 0 && <>
      <span><kbd>↑</kbd><kbd>↓</kbd>Auswählen</span>
      {!readOnly && <span><kbd>↵</kbd>Ausführen</span>}
    </>}
    {tabHint && <span><kbd>Tab</kbd>{tabHint}</span>}
    <output aria-live="polite">{count === 1 ? "1 Treffer" : `${count} Treffer`}</output>
  </footer>;
}
