import type { z } from "zod";
import type { networkSchema, participantSchema, presenceSchema, statusSchema } from "../lib/collab-schema";

export type CollabStatus = z.infer<typeof statusSchema>;
export type Participant = z.infer<typeof participantSchema>;
export type Presence = z.infer<typeof presenceSchema>;
export type Pointer = NonNullable<Presence["pointer"]>;
export type PointerArea = Pointer["area"];
export type Network = z.infer<typeof networkSchema>;
export type CollabEnd = NonNullable<CollabStatus["ended"]>;
export type PeerPresences = ReadonlyMap<number, Presence>;
export type PeerMarks = Readonly<Record<number, number>>;

export interface CollabState {
  status: CollabStatus;
  dialogOpen: boolean;
  panelOpen: boolean;
  following: number | null;
  marks: PeerMarks;
}
