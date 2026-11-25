import type { ExecuteCommand } from "@/editor/inspector/types/properties";
export interface CanvaBrowserProps { execute: ExecuteCommand; busy: boolean }
export type CanvaFormat = "png" | "mp4" | "pdf";
export interface CanvaRequest { id?: string; search?: string; continuation?: string; format?: CanvaFormat }
export type CanvaTask = { kind: "portal" } | { kind: "connect" } | { kind: "disconnect" } | { kind: "forget" } | { kind: "configure"; clientId: string; clientSecret: string } | { kind: "import"; id: string };
export interface CanvaCredentialsFormProps { redirectUri: string; pending: boolean; onSave: (clientId: string, clientSecret: string) => void; onOpenPortal: () => void }
