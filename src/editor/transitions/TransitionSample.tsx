import type { TransitionSampleProps } from "./types/transition-library";

export function TransitionSample({ kind }: TransitionSampleProps) {
  return <span className="transition-sample" data-kind={kind} aria-hidden="true"><i>A</i><i>B</i></span>;
}
