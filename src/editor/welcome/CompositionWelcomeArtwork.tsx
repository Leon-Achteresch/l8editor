import { Pause, Play, Repeat2 } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { useWelcomePlayback } from "./hooks/use-welcome-playback";
import { WelcomeLoopScene } from "./WelcomeLoopScene";
import { WelcomeLoopTimeline } from "./WelcomeLoopTimeline";
import type { CompositionWelcomeArtworkProps } from "./types/composition-welcome-artwork";

export function CompositionWelcomeArtwork({ busy }: CompositionWelcomeArtworkProps) {
  const { progress, paused, reducedMotion, togglePlayback } = useWelcomePlayback();
  const playbackTitle = paused ? "Animation abspielen" : "Animation pausieren";
  return <figure className="welcome-film" aria-label="Out of frame: Eine kleine Idee springt aus ihrem Rahmen und wird vom Cursor zurückgeholt.">
    <figcaption className="welcome-film-bar">
      <span className="welcome-film-name"><span className="welcome-film-dot" />OUT OF FRAME<span className="welcome-film-edition"> / MOTION STUDY 001</span></span>
      <div className="welcome-film-playback">
        <span>{!reducedMotion && <Repeat2 size={12} aria-hidden="true" />}{reducedMotion ? "STANDBILD" : "12 S LOOP"}</span>
        {!reducedMotion && <IconButton icon={paused ? <Play /> : <Pause />} title={playbackTitle} tooltip={playbackTitle} size="icon-sm" onClick={togglePlayback} aria-pressed={paused} disabled={busy} />}
      </div>
    </figcaption>
    <div className="welcome-film-stage"><WelcomeLoopScene progress={progress} /></div>
    <WelcomeLoopTimeline progress={progress} />
  </figure>;
}
