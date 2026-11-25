import { invoke } from "@tauri-apps/api/core";
import { z } from "zod";
import type { CanvaRequest } from "../types/canva";

const statusSchema = z.object({ configured: z.boolean(), connected: z.boolean(), redirectUri: z.string() });
const listingSchema = z.object({ items: z.array(z.object({ id: z.string(), title: z.string().optional(), name: z.string().optional(), thumbnail: z.object({ url: z.string().url() }).optional() })), continuation: z.string().optional() });
const exportSchema = z.object({ job: z.object({ id: z.string(), status: z.enum(["in_progress", "success", "failed"]), urls: z.array(z.string().url()).optional() }) });

async function call(command: string, args?: Record<string, unknown>) {
  try { return await invoke<unknown>(command, args); }
  catch (cause) { throw new Error(typeof cause === "string" ? cause : "Canva-Anfrage fehlgeschlagen."); }
}

export async function readCanvaStatus() { return statusSchema.parse(await call("canva_status")); }
export async function saveCanvaCredentials(clientId: string, clientSecret: string) { await call("canva_configure", { clientId, clientSecret }); }
export async function openCanvaPortal() { await call("canva_open_portal"); }
export async function connectCanva() { await call("canva_connect"); }
export function cancelCanvaConnect() { void invoke("canva_cancel_connect").catch(() => {}); }
export async function disconnectCanva(forget: boolean) { await call("canva_disconnect", { forget }); }
export async function listCanvaDesigns(request: Pick<CanvaRequest, "search" | "continuation">) { return listingSchema.parse(await call("canva_request", { operation: "designs", ...request })); }
export async function startCanvaExport(request: Pick<CanvaRequest, "id" | "format">) { return exportSchema.parse(await call("canva_request", { operation: "export", ...request })); }
export async function readCanvaExport(id: string) { return exportSchema.parse(await call("canva_request", { operation: "exportStatus", id })); }
