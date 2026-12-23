import { Button } from "@/components/ui/button";
import { CLOSENESS_LABELS, MAX_VARIANTS } from "./lib/reference-message";
import type { ReferenceWishFieldsProps } from "./types/reference-panel";
import type { Closeness } from "./types/reference-video";

const CLOSENESS: readonly Closeness[] = ["free", "style", "exact"];
const VARIANTS = Array.from({ length: MAX_VARIANTS }, (_, index) => index + 1);

export function ReferenceWishFields({ wish, onChange }: ReferenceWishFieldsProps) {
  return <div className="ai-reference-fields">
    <span id="ai-reference-closeness">Nähe</span>
    <div data-studio-control="segmented" role="group" aria-labelledby="ai-reference-closeness">
      {CLOSENESS.map((closeness) => <Button key={closeness} type="button" variant="ghost" aria-pressed={wish.closeness === closeness} onClick={() => onChange({ closeness })}>{CLOSENESS_LABELS[closeness]}</Button>)}
    </div>
    <span id="ai-reference-variants">Varianten</span>
    <div data-studio-control="segmented" role="group" aria-labelledby="ai-reference-variants">
      {VARIANTS.map((variants) => <Button key={variants} type="button" variant="ghost" aria-pressed={wish.variants === variants} onClick={() => onChange({ variants })}>{variants}</Button>)}
    </div>
  </div>;
}
