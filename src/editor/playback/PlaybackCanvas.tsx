import type { PlaybackSurface } from "./types/preview";
import "./playback.css";

export function PlaybackCanvas({ canvasRef, active, preparing, progress }: PlaybackSurface) {
  return <>
    <canvas ref={canvasRef} className="playback-canvas" hidden={!active} role="img" aria-label="Videovorschau" />
    {preparing && <div className="playback-preparation" role="status">
      <span>Vorschau vorbereiten · {Math.round(progress * 100)} %</span>
      <progress aria-label="Vorschau vorbereiten" max={1} value={progress} />
    </div>}
  </>;
}
