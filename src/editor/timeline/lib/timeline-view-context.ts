import { createContext } from "react";
import type { TimelineViewStates } from "../types/view-state";

export const TimelineViewContext = createContext<TimelineViewStates | null>(null);
