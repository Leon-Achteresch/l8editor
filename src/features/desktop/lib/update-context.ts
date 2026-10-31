import { createContext } from "react";
import type { DesktopUpdates } from "../types/updates";

export const DesktopUpdateContext = createContext<DesktopUpdates | null>(null);
