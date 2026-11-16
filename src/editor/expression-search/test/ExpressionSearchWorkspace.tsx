import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ExpressionSearchPalette } from "../ExpressionSearchPalette";
import type { ExpressionHit } from "../types/expression-search";

export function ExpressionSearchWorkspace() {
  const [open, setOpen] = useState(true);
  const [target, setTarget] = useState<ExpressionHit | null>(null);
  return <main className="editor studio-editor" style={{ padding: 24 }}>
    <h1>l8editor · Expressiontexte</h1><p>Synthetische Testdaten · keine native Projektnavigation</p>
    <Button onClick={() => setOpen(true)}>Expressions durchsuchen</Button>
    {target && <p role="status">Simulierte Fundstelle: {target.compName} / {target.layerName} / {target.path}</p>}
    <ExpressionSearchPalette open={open} onOpenChange={setOpen} projectGeneration={1} projectPath="/fixture.ecproj" revision={42} busy={false} execute={async () => true} onReveal={setTarget} />
  </main>;
}
