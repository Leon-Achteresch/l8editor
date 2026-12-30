import { Channel, invoke } from "@tauri-apps/api/core";
import { z } from "zod";
import { withRecentImages } from "@/features/ai-chat/lib/recent-images";
import type { ChatMessage } from "@/features/ai-chat/types/ai-chat";
import type { AiTarget } from "@/features/ai-chat/types/ai-profile";
import type { StudioCapacity } from "../types/studio-capacity";
import type { StudioFont } from "../types/studio-context";
import type { StudioFound } from "../types/studio-found";
import type { StudioCheckedMedia } from "../types/studio-media-problem";
import type { StudioAgentTurn } from "../types/studio-outcome";
import type { StudioEvent } from "../types/studio-run";
import type { StudioStyle } from "../types/studio-style";
import type { StudioProject, StudioThread, StudioThreadMeta, StudioVersion } from "../types/studio-thread";
import type { StudioThreadPatch } from "../types/studio-thread-patch";
import type { StudioTurn } from "../types/studio-turn";
import { savedThread } from "./studio-saved-thread";
import { capacitySchema, checkedMediaSchema, foundSchema, projectsSchema, studioEventSchema, studioTurnSchema, styleSchema, threadMetaSchema, threadSchema, versionSchema } from "./studio-schemas";

export async function loadStudioProjects(): Promise<StudioProject[]> {
  return projectsSchema.parse(await invoke<unknown>("studio_projects"));
}

export async function loadStudioThread(id: string): Promise<StudioThread> {
  return threadSchema.parse(await invoke<unknown>("studio_thread_load", { id }));
}

export async function saveStudioThread(thread: StudioThread): Promise<void> {
  await invoke("studio_thread_save", { thread: savedThread(thread) });
}

export async function updateStudioThread(id: string, patch: StudioThreadPatch): Promise<StudioThreadMeta> {
  return threadMetaSchema.parse(await invoke<unknown>("studio_thread_update", { id, patch }));
}

export async function deleteStudioThread(id: string): Promise<void> {
  await invoke("studio_thread_delete", { id });
}

export async function searchStudioThreads(text: string): Promise<StudioFound[]> {
  return z.array(foundSchema).parse(await invoke<unknown>("studio_thread_search", { text }));
}

export async function studioCapacity(): Promise<StudioCapacity> {
  return capacitySchema.parse(await invoke<unknown>("studio_capacity"));
}

export async function importStudioFont(thread: string, path: string): Promise<StudioFont> {
  const [font] = z.array(z.object({ family: z.string() })).min(1).parse(await invoke<unknown>("studio_fonts_add", { thread, files: [path] }));
  return font;
}

export async function createStudioProject(name: string): Promise<string> {
  return z.object({ path: z.string() }).parse(await invoke<unknown>("studio_project_create", { name })).path;
}

export async function createStudioVersion(thread: string, end: number): Promise<StudioVersion | null> {
  return versionSchema.nullable().parse(await invoke<unknown>("studio_version_create", { thread, end }));
}

export async function currentStudioVersion(thread: string): Promise<string | null> {
  return z.string().nullable().parse(await invoke<unknown>("studio_version_current", { thread }));
}

export async function restoreStudioVersion(thread: string, version: string): Promise<StudioVersion> {
  return versionSchema.parse(await invoke<unknown>("studio_version_restore", { thread, version }));
}

export async function forkStudioThread(thread: string, version: string, title: string): Promise<StudioThread> {
  return threadSchema.parse(await invoke<unknown>("studio_thread_fork", { thread, version, title }));
}

export async function checkStudioMedia(paths: string[]): Promise<StudioCheckedMedia[]> {
  return z.array(checkedMediaSchema).parse(await invoke<unknown>("studio_media_check", { paths }));
}

export async function loadStudioStyles(): Promise<StudioStyle[]> {
  return z.array(styleSchema).parse(await invoke<unknown>("studio_styles"));
}

export async function saveStudioStyle(style: StudioStyle): Promise<StudioStyle> {
  return styleSchema.parse(await invoke<unknown>("studio_style_save", { style }));
}

export async function deleteStudioStyle(id: string): Promise<void> {
  await invoke("studio_style_delete", { id });
}

export async function sendStudioTurn(id: string, target: AiTarget, messages: ChatMessage[], studio: StudioTurn, onEvent: (event: StudioEvent) => void): Promise<StudioAgentTurn> {
  const channel = new Channel<unknown>();
  channel.onmessage = (payload) => {
    const event = studioEventSchema.safeParse(payload);
    if (event.success) onEvent(event.data);
  };
  return studioTurnSchema.parse(await invoke<unknown>("ai_agent", {
    id, profile: target.profile, model: target.model, messages: withRecentImages(messages),
    guidance: { show: false, progress: null }, studio, onEvent: channel,
  }));
}
