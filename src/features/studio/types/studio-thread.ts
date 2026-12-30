import type { ImageBlock, Transcript } from "@/features/ai-chat/types/ai-chat";
import type { StudioAiTarget } from "./studio-ai-target";
import type { StudioContext } from "./studio-context";
import type { StudioReference } from "./studio-reference";

export interface StudioParent {
  thread: string;
  call: string;
}

export interface StudioThreadMeta {
  id: string;
  project: string | null;
  title: string;
  createdAt: number;
  updatedAt: number;
  archived: boolean;
  unread: boolean;
  pinned: boolean;
  order: number | null;
  parent: StudioParent | null;
}

export type StudioMessageState = "planned" | "running" | "stopped" | "failed";

export type StudioMessageKind = "message" | "answer" | "continue";

export interface StudioQueuedMessage {
  id: string;
  kind: StudioMessageKind;
  state: StudioMessageState;
  queuedAt: number;
  call: string | null;
  reference: StudioReference | null;
  text: string;
  context: StudioContext;
  images: ImageBlock[];
  files: string[];
  plan: boolean;
  provider: StudioAiTarget | null;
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
  recipient?: string | null;
  from?: number;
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
