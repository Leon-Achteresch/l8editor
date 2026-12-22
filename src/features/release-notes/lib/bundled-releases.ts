import history from "../release-notes.json";
import { releaseHistorySchema } from "./release-notes-schema";
import type { Release } from "../types/release-notes";

const parsed = releaseHistorySchema.safeParse(history);

export const BUNDLED_RELEASES: readonly Release[] = parsed.success ? parsed.data : [];
