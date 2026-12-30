import type { StudioThreadMeta } from "./studio-thread";

export type StudioThreadPatch = Partial<Pick<StudioThreadMeta, "title" | "archived" | "unread" | "project" | "pinned" | "order">>;
