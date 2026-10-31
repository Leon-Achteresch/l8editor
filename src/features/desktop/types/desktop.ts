import type { ReactNode } from "react";
import type { z } from "zod";
import type { desktopInfoSchema } from "../lib/desktop-info";

export type DesktopInfo = z.infer<typeof desktopInfoSchema>;
export type DesktopTokenProvider = (() => Promise<string | null>) | null;
export interface DesktopProviderProps { children: ReactNode }
