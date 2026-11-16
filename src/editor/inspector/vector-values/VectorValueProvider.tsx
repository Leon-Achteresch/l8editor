import { useState } from "react";
import { VectorValueContext } from "./lib/vector-value-context";
import type { VectorValueProviderProps, VectorValueSnapshot } from "./types/vector-values";

export function VectorValueProvider({ children }: VectorValueProviderProps) {
  const [snapshot, setSnapshot] = useState<VectorValueSnapshot | null>(null);
  return <VectorValueContext.Provider value={{ snapshot, setSnapshot }}>{children}</VectorValueContext.Provider>;
}
