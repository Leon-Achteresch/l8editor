import { vi } from "vitest";
import { EMPTY_ANSWER } from "@/features/ai-chat/lib/turn-events";
import { useStudioLayoutStore } from "../shell/lib/studio-layout-store";
import { useStudioStore } from "../lib/studio-store";
import type { StudioRun } from "../types/studio-run";
import type { StudioProject, StudioThreadMeta } from "../types/studio-thread";

export const NOW = new Date(2026, 5, 15, 12).getTime();
export const FILM = "C:/Videos/Film/Film.ecproj";
export const INTRO = "C:/Videos/Intro/Intro.ecproj";
const MINUTE = 60_000;

export function sampleThread(id: string, project: string | null, minutes: number, more: Partial<StudioThreadMeta> = {}): StudioThreadMeta {
  return { id, project, title: `Chat ${id}`, createdAt: NOW - minutes * MINUTE, updatedAt: NOW - minutes * MINUTE, archived: false, unread: false, pinned: false, order: null, parent: null, ...more };
}

export function sampleRun(thread: string, more: Partial<StudioRun> = {}): StudioRun {
  return { answer: `answer-${thread}`, thread, place: "app", message: null, phase: "answering", startedAt: NOW, stepStartedAt: NOW, workedUntil: null, stopping: false, engine: null, progress: null, live: EMPTY_ANSWER, ...more };
}

export function sampleProject(name: string, path: string | null, threads: StudioThreadMeta[], exists = true): StudioProject {
  return { path, name, updatedAt: Math.max(0, ...threads.map((thread) => thread.updatedAt)), exists, threads };
}

export function showStudio(projects: StudioProject[]) {
  useStudioStore.setState({ ...useStudioStore.getInitialState(), projects, projectsStatus: "ready", threads: {}, drafts: {}, loadProjects: vi.fn(async () => {}) }, true);
  useStudioLayoutStore.setState(useStudioLayoutStore.getInitialState(), true);
}
