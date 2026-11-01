import type { TooltipDesignProps } from "./types/tooltip-variant";

export function TooltipDesign({ variant }: TooltipDesignProps) {
  return <div className={`dev-tooltip-design dev-tooltip-${variant.id}`}>
    {variant.context && <span className="dev-tooltip-meta">{variant.context}</span>}
    <div className="dev-tooltip-title"><strong>Komposition exportieren</strong>{variant.shortcut && <kbd>{variant.shortcut}</kbd>}</div>
    {variant.description && <p>{variant.description}</p>}
  </div>;
}
