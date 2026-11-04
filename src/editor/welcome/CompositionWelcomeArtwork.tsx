import { Pause, Play } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { useWelcomePlayback } from "./hooks/use-welcome-playback";
import { WelcomeLoopScene } from "./WelcomeLoopScene";
import type { CompositionWelcomeArtworkProps } from "./types/composition-welcome-artwork";

export function CompositionWelcomeArtwork({ busy }: CompositionWelcomeArtworkProps) {
  const { progress, paused, reducedMotion, togglePlayback } = useWelcomePlayback();
  const playbackTitle = paused ? "Animation abspielen" : "Animation pausieren";
  return <figure className="welcome-film" aria-label="Out of frame: Spielerische Motion-Schleife.">
    <WelcomeLoopScene progress={progress} />
    {!reducedMotion && <div className="welcome-film-playback">
      <IconButton icon={paused ? <Play /> : <Pause />} title={playbackTitle} tooltip={playbackTitle} size="icon-sm" onClick={togglePlayback} aria-pressed={paused} disabled={busy} />
    </div>}
  </figure>;
}
