import type { StudioEvent } from "./studio-run";

export type StudioChildStep = StudioEvent | { type: "start"; task: string } | { type: "end"; error: string | null };

export interface StudioChildEvent {
  parent: string;
  call: string;
  child: string;
  title: string;
  event: StudioChildStep;
}
