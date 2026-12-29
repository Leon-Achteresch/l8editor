import type { ImageBlock, Transcript } from "@/features/ai-chat/types/ai-chat";
import type { StudioContext } from "./studio-context";

export interface StudioThreadMeta {
  id: string;
  project: string | null;
  title: string;
  createdAt: number;
  updatedAt: number;
  archived: boolean;
  unread: boolean;
}

export type StudioMessageState = "planned" | "running" | "stopped" | "failed";

export interface StudioQueuedMessage {
  id: string;
  state: StudioMessageState;
  text: string;
  context: StudioContext;
  images: ImageBlock[];
  files: string[];
  plan: boolean;
}

export interface StudioVersion {
  id: string;
  number: number;
  createdAt: number;
  end: number;
  image: string | null;
}

export interface StudioAnswer {
  end: number;
  startedAt: number;
  workedUntil: number | null;
  finishedAt: number;
}

export interface StudioThread extends StudioThreadMeta {
  transcript: Transcript;
  queue: StudioQueuedMessage[];
  versions: StudioVersion[];
  answers: StudioAnswer[];
}

export interface StudioProject {
  path: string | null;
  name: string;
  updatedAt: number;
  exists: boolean;
  threads: StudioThreadMeta[];
}
