export interface CheckedVersion {
  key: string;
  known: boolean;
  version: string | null;
}

export interface VersionStanding {
  current: string | null;
  changed: string | null;
}
