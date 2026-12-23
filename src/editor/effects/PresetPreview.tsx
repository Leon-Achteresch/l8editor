import type { PresetPreviewProps, PresetPreviewStyle } from "./types/motion-preset";
import { presetPreview } from "./lib/preset-previews";

export function PresetPreview({ preset }: PresetPreviewProps) {
  const { strip, poster } = presetPreview(preset);
  const style: PresetPreviewStyle = { "--poster": poster };
  return <span className="preset-preview" aria-hidden="true">
    {strip && <img src={strip} style={style} alt="" loading="lazy" decoding="async" draggable={false} />}
  </span>;
}
