import { createContext } from "react";

export const SnapTargetsContext = createContext<((layer: number) => number[]) | null>(null);
