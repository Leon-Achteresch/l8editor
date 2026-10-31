import { createContext } from "react";
import type { DesktopTokenProvider } from "../types/desktop";

export const DesktopSessionContext = createContext<DesktopTokenProvider>(null);
