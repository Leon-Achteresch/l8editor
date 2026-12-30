import type { StudioEvent } from "./studio-run";

export type StudioChildStep = StudioEvent | { type: "started" } | { type: "ended"; state: "done" | "failed" | "stopped"; error: string | null };

export interface StudioChildEvent {
  parent: string;
  call: string;
  child: string;
  title: string;
  event: StudioChildStep;
}
