export interface ProjectBackup {
  path: string;
  project: string | null;
}

export interface BackupRequestState {
  requested: ProjectBackup | null;
  request: (backup: ProjectBackup) => void;
  take: () => ProjectBackup | null;
}
