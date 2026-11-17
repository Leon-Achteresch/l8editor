import { useState } from "react";
import { FontBatchContext, createFontBatchStore } from "./lib/font-batch-store";
import type { FontBatchProviderProps } from "./types/font-batch";

export function FontBatchProvider({ children, generation }: FontBatchProviderProps) {
  const [scope, setScope] = useState(() => ({ generation, store: createFontBatchStore() }));
  if (scope.generation !== generation) setScope({ generation, store: createFontBatchStore() });
  return <FontBatchContext.Provider value={scope.store}>{children}</FontBatchContext.Provider>;
}
