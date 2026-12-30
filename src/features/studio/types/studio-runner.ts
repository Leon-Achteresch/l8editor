export interface StudioRunner {
  pump: () => void;
  stop: (nextThread?: string | null) => void;
  settled: () => Promise<void>;
  occupy: (thread: string, task: (stillWanted: () => boolean) => Promise<void>) => Promise<boolean>;
}
