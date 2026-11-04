import { useEffect, useRef, useState } from "react";
import { animate, useMotionValue } from "motion/react";
import type { AnimationPlaybackControls } from "motion/react";
import { useMotionFeedback } from "@/hooks/use-motion-feedback";
import { WELCOME_LOOP_SECONDS, WELCOME_STILL_PROGRESS } from "../lib/welcome-loop";

export function useWelcomePlayback() {
  const { reducedMotion } = useMotionFeedback();
  const [paused, setPaused] = useState(false);
  const progress = useMotionValue(reducedMotion ? WELCOME_STILL_PROGRESS : 0);
  const playback = useRef<AnimationPlaybackControls | null>(null);

  useEffect(() => {
    if (reducedMotion) {
      progress.set(WELCOME_STILL_PROGRESS);
      return;
    }
    progress.set(0);
    const animation = animate(progress, 1, { duration: WELCOME_LOOP_SECONDS, ease: "linear", repeat: Infinity });
    playback.current = animation;
    return () => {
      animation.stop();
      playback.current = null;
    };
  }, [progress, reducedMotion]);

  useEffect(() => {
    const syncPlayback = () => {
      if (paused || document.hidden) playback.current?.pause();
      else playback.current?.play();
    };
    syncPlayback();
    document.addEventListener("visibilitychange", syncPlayback);
    return () => document.removeEventListener("visibilitychange", syncPlayback);
  }, [paused, reducedMotion]);

  return { progress, paused, reducedMotion, togglePlayback: () => setPaused((value) => !value) };
}
