import { PreparationProgress } from "./PreparationProgress";
import type { PlaybackSurface } from "./types/preview";

export function PlaybackStatus({ preparing, progress, notice }: Pick<PlaybackSurface, "preparing" | "progress" | "notice">) {
  if (!notice && !(preparing && progress)) return null;
  return <div className="playback-status" role="status">
    {preparing && progress ? <PreparationProgress progress={progress} /> : <span>{notice}</span>}
  </div>;
}
