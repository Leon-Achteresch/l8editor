import type { SoundScore } from "../types/sound";

export type Effects = Omit<SoundScore, "music">;
