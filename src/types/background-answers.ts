export interface BackgroundAnswer {
  project: string;
  title: string;
  stop: () => Promise<void>;
}

export interface BackgroundAnswersState {
  answers: BackgroundAnswer[];
  inApp: string | null;
}
