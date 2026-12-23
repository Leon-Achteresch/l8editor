import { useState } from "react";
import type { CSSProperties } from "react";
import { Input } from "@/components/ui/input";
import type { CompareViewProps } from "./types/color";

export function CompareView({ before, after }: CompareViewProps) {
  const [split, setSplit] = useState(50);
  const style: CSSProperties & Record<"--split", string> = { "--split": `${split}%`, aspectRatio: `${after.width} / ${after.height}` };
  return <div className="compare-view" style={style}>
    <img src={after.src} alt="Nachher" draggable={false} />
    <img className="compare-before" src={before.src} alt="Vorher" draggable={false} />
    <span className="compare-label" data-side="before" aria-hidden="true">Vorher</span>
    <span className="compare-label" data-side="after" aria-hidden="true">Nachher</span>
    <span className="compare-line" aria-hidden="true" />
    <Input type="range" min="0" max="100" step="1" value={split} aria-label="Grenze zwischen vorher und nachher" onChange={(event) => setSplit(Number(event.target.value))} />
  </div>;
}
