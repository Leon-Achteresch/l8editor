import type { AiProfile } from "@/features/ai-chat/types/ai-profile";
import type { AgentTurn, ChatMessage } from "@/features/ai-chat/types/ai-chat";
import type { StudioCapacity } from "./studio-capacity";
import type { StudioFound } from "./studio-found";
import type { StudioEvent } from "./studio-run";
import type { StudioThread, StudioVersion } from "./studio-thread";
import type { StudioTurn } from "./studio-turn";

export interface FakeTurn {
  id: string;
  profile: string;
  messages: ChatMessage[];
  studio: StudioTurn;
  project: string | null;
  emit: (event: StudioEvent) => void;
  finish: (turn?: Partial<AgentTurn>) => void;
  fail: (reason: string) => void;
}

export interface FakeItem {
  id: number;
  name: string;
  type: string;
  size?: [number, number];
  duration?: number;
  layers?: number;
}

export interface FakeStudio {
  path: string | null;
  dirty: boolean;
  epoch: number;
  items: FakeItem[];
  layers: Record<number, { id: number; name: string }[]>;
  turns: FakeTurn[];
  threads: Map<string, StudioThread>;
  profiles: AiProfile[];
  versions: StudioVersion[];
  current: string | null;
  originals: StudioVersion[];
  missing: Set<string>;
  broken: Map<string, string>;
  calls: [string, unknown][];
  failing: Map<string, string>;
  holding: Map<string, Promise<void>>;
  dialog: string;
  capacity: StudioCapacity | null;
  found: StudioFound[];
  kept: Map<string, StudioVersion[]>;
  confirm: ((payload: unknown) => void) | null;
}
