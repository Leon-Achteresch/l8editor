import type { Beat, Mixer } from "../types/synth";

export type Player = (mixer: Mixer, beat: Beat, index: number) => void;
