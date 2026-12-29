import { createContext } from "react";

export const SnapTargetsContext = createContext<((moving: number[], withGroups?: boolean) => number[]) | null>(null);
