export type AnswerMode = "do" | "show";

export interface Guidance {
  show: boolean;
  progress: string | null;
}

export interface AiAnswerModeProps {
  mode: AnswerMode;
  onChange: (mode: AnswerMode) => void;
}
