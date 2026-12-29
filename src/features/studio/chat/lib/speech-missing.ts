import type { StudioTurnModel } from "../types/studio-turn-model";

const MISSING = /sprachmodell|speech\.model|speech model/i;

export function speechModelMissing(turn: StudioTurnModel | undefined) {
  return turn?.items.some((item) => item.kind === "work" && item.entries.some((entry) => entry.kind === "step" && entry.result?.is_error === true && MISSING.test(entry.result.content))) === true;
}
