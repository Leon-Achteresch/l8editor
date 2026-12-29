export interface ProjectBackup {
  path: string;
  project: string | null;
}

export interface OpenedBackup {
  savedAt: number;
  epoch: number;
  project: string;
}

export interface BackupRequestState {
  opened: OpenedBackup | null;
  showOpened: (backup: OpenedBackup | null) => void;
  requested: ProjectBackup | null;
  request: (backup: ProjectBackup) => void;
  take: () => ProjectBackup | null;
}
