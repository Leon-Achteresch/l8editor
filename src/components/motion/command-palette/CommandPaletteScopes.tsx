import { useEffect, useId, useRef } from "react";
import { Button } from "@/components/ui/button";
import { SelectionIndicator } from "../selection-indicator";
import type { CommandPaletteScopesProps } from "../types/command-palette-parts";

export function CommandPaletteScopes({ scopes, active, total, counts, onSelect }: CommandPaletteScopesProps) {
  const ref = useRef<HTMLDivElement>(null);
  const indicatorId = useId();
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>("[aria-pressed=true]")?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, [active]);
  return <div ref={ref} className="command-palette-scopes" data-command-categories role="group" aria-label="Befehlskategorien">
    {["", ...scopes].map((scope) => {
      const count = scope ? counts.get(scope) ?? 0 : total;
      return <Button key={scope} variant="ghost" type="button" tabIndex={-1} className="command-palette-scope" aria-pressed={active === scope} data-empty={count === 0 || undefined} onClick={() => onSelect(scope)}>
        {active === scope && <SelectionIndicator layoutId={indicatorId} />}
        {scope || "Alle"}<span aria-hidden="true">{count}</span>
      </Button>;
    })}
  </div>;
}
