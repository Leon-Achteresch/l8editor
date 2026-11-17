import { useState } from "react";
import { Button } from "@/components/ui/button";
import { CompositionVariantDialog } from "./CompositionVariantDialog";
import type { CompositionVariantProps } from "./types/composition-variant";

export function CompositionVariant(props: CompositionVariantProps) {
  const context = `${props.generation}:${props.revision}:${props.root}:${props.name}`;
  const [openContext, setOpenContext] = useState<string | null>(null);
  return <>
    <Button size="sm" variant="outline" disabled={props.busy} onClick={() => setOpenContext(context)}>Variante …</Button>
    {openContext === context && <CompositionVariantDialog key={context} {...props} onClose={() => setOpenContext(null)} />}
  </>;
}
