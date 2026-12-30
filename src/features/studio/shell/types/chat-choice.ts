export interface ChatChoice {
  openThread: (id: string) => Promise<void>;
  openBeside: (id: string) => Promise<void>;
  newThread: (project: string | null) => Promise<void>;
  openProject: (path: string) => Promise<void>;
}
