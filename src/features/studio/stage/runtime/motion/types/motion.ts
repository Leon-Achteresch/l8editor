export type Easing = (progress: number) => number;

export type MotionValue = number | readonly number[] | string;

export interface SpringOptions {
  delay?: number;
  stiffness?: number;
  damping?: number;
  mass?: number;
  from?: number;
  to?: number;
}

export interface StaggerOptions {
  from?: "start" | "end" | "center" | "random";
  count?: number;
}

export interface SequencePart {
  name: string;
  from: number;
  to: number;
}

export interface SequenceState {
  name: string;
  index: number;
  t: number;
  progress: number;
  duration: number;
  enter: number;
  exit: number;
  is: (name: string) => boolean;
  part: (name: string) => { t: number; progress: number; active: boolean };
}
