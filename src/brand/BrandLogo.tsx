import type { BrandLogoProps } from "./types/brand-logo";

export function BrandLogo({ compact = false }: BrandLogoProps) {
  return <span className="l8-brand" aria-label="l8 editor">
    <img src="/brand/l8-editor.svg" width={compact ? 28 : 36} height={compact ? 28 : 36} alt="" draggable={false} />
    {!compact && <span className="l8-brand-wordmark">editor<span>Motion studio</span></span>}
  </span>;
}
