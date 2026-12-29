import { Suspense } from "react";
import { useAfterStart } from "@/hooks/use-after-start";
import { useEarlyGlossaryRequest } from "./hooks/use-early-glossary-request";
import { LazyGlossaryPalette } from "./LazyGlossaryPalette";

export function GlossaryHost() {
  const started = useAfterStart(true);
  const requested = useEarlyGlossaryRequest(!started);
  return (started || requested) && <Suspense fallback={null}><LazyGlossaryPalette startOpen={requested} /></Suspense>;
}
