import { createContext } from "react";
import type { VectorValueClipboard } from "../types/vector-values";

export const VectorValueContext = createContext<VectorValueClipboard | null>(null);
