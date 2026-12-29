export interface SpeechModel {
  id: string;
  name: string;
  size: number;
  installed: boolean;
  recommended?: boolean;
}

export interface SpeechModels {
  models: SpeechModel[];
  busy?: unknown;
  progress?: { fraction: number } | null;
  error?: string | null;
}
