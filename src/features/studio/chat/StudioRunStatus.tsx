import { Spinner } from "@/components/ui/spinner";
import { useElapsed } from "./hooks/use-elapsed";
import { formatDuration } from "./lib/format-duration";
import type { StudioRunStatusProps } from "./types/studio-chat-props";

export function StudioRunStatus({ run, label }: StudioRunStatusProps) {
  const elapsed = useElapsed(run.stepStartedAt);
  return <p className="studio-run-status"><Spinner aria-hidden="true" /><span>{label}</span><time aria-hidden="true">{formatDuration(elapsed)}</time></p>;
}
