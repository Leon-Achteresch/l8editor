import type { ThreadStateMarkProps } from "./types/studio-sidebar";

export function StudioThreadState({ state }: ThreadStateMarkProps) {
  return <span className="studio-thread-state" data-state={state ?? undefined} aria-hidden="true" />;
}
