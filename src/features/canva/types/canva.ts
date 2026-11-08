import type { ExecuteCommand } from "@/editor/types/properties";
export interface CanvaBrowserProps { execute: ExecuteCommand; busy: boolean }
export type CanvaFormat = "png" | "mp4" | "pdf";
