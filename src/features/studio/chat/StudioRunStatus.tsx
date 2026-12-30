import { Progress } from "@/components/ui/progress";
import { Spinner } from "@/components/ui/spinner";
import { useElapsed } from "./hooks/use-elapsed";
import { formatDuration } from "./lib/format-duration";
import type { StudioRunStatusProps } from "./types/studio-chat-props";
import "./studio-run-status.css";

export function StudioRunStatus({ run, label }: StudioRunStatusProps) {
  const elapsed = useElapsed(run.stepStartedAt);
  return <div className="studio-run-status">
    <Spinner aria-hidden="true" /><span className="studio-shimmer">{label}</span><time aria-hidden="true">{formatDuration(elapsed)}</time>
    {run.progress && <Progress value={run.progress.share * 100} aria-hidden="true" />}
  </div>;
}
