import { PlaybackStatus } from "./PlaybackStatus";
import type { PlaybackSurface } from "./types/preview";
import "./playback.css";

export function PlaybackCanvas({ canvasRef, active, preparing, progress, notice }: PlaybackSurface) {
  return <>
    <canvas ref={canvasRef} className="playback-canvas" hidden={!active} role="img" aria-label="Videovorschau" />
    <PlaybackStatus preparing={preparing} progress={progress} notice={notice} />
  </>;
}
