export interface StudioRunner {
  pump: () => void;
  stop: (thread: string | null) => void;
  makeRoom: (thread: string) => Promise<void>;
  settled: (thread: string) => Promise<void>;
  occupy: (thread: string, task: (stillWanted: () => boolean) => Promise<void>) => Promise<boolean>;
}
