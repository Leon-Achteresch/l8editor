import { brandHex } from "./lib/brand-color";
import type { BrandSwatchProps } from "./types/brand-color";

export function BrandSwatch({ color }: BrandSwatchProps) {
  const hex = brandHex(color);
  return <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
    <span aria-hidden="true" className="size-3 shrink-0 rounded-sm ring-1 ring-inset ring-border" style={{ backgroundColor: hex }} />
    {hex}
  </span>;
}
