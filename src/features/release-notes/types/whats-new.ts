import type { Release } from "./release-notes";

export interface WhatsNew {
  releases: readonly Release[];
  open: boolean;
  close: () => void;
}

export interface WhatsNewDialogProps {
  version: string | undefined;
}

export interface ReleaseNotesProps {
  release: Release;
}

export interface ReleaseHistoryProps {
  releases: readonly Release[];
}
