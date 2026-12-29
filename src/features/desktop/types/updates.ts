import type { Release } from "@/features/release-notes/types/release-notes";

export type UpdatePhase = "idle" | "checking" | "available" | "downloading" | "downloaded" | "installing" | "installed" | "current" | "unavailable" | "error";

export interface UpdateState {
  phase: UpdatePhase;
  version: string | null;
  notes: string | null;
  releases: readonly Release[];
  downloaded: number;
  total: number | null;
  checkedAt: number | null;
  error: string | null;
  waitingForExport: boolean;
}

export interface DesktopUpdates extends UpdateState {
  check: () => Promise<void>;
  download: () => Promise<void>;
  install: () => Promise<void>;
  restart: () => Promise<void>;
}
