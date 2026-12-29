import type { AgentTurn, ChatMessage, TurnEvent } from "@/features/ai-chat/types/ai-chat";
import type { StudioThread, StudioVersion } from "./studio-thread";
import type { StudioTurn } from "./studio-turn";

export interface FakeTurn {
  id: string;
  profile: string;
  messages: ChatMessage[];
  studio: StudioTurn;
  project: string | null;
  emit: (event: TurnEvent) => void;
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
  versions: StudioVersion[];
  calls: [string, unknown][];
  failing: Map<string, string>;
  holding: Map<string, Promise<void>>;
  dialog: string;
  confirm: ((payload: unknown) => void) | null;
}
