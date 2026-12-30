import { useEffect } from "react";
import { matchesPaletteShortcut, OPEN_OVERLAY } from "@/components/motion/lib/palette-shortcut";
import { cancelVoice, finishVoice, startVoice, voiceIn } from "../lib/voice-session";
import { VOICE_KEYS } from "../lib/voice-shortcut";

export const HOLD_MS = 500;

export function useVoiceShortcut(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    let pressedAt: number | null = null;
    const press = (event: KeyboardEvent) => {
      if (!matchesPaletteShortcut(event, VOICE_KEYS) || document.querySelector(OPEN_OVERLAY)) return;
      event.preventDefault();
      event.stopPropagation();
      if (event.repeat) return;
      const { phase } = voiceIn();
      if (phase === "listening") finishVoice("text");
      if (phase !== "idle") return;
      pressedAt = performance.now();
      void startVoice();
    };
    const release = () => {
      const held = pressedAt !== null && performance.now() - pressedAt >= HOLD_MS;
      pressedAt = null;
      if (!held) return;
      if (voiceIn().phase === "asking") cancelVoice();
      else finishVoice("send");
    };
    const forget = () => { pressedAt = null; };
    window.addEventListener("keydown", press, true);
    window.addEventListener("keyup", release, true);
    window.addEventListener("blur", forget);
    return () => {
      window.removeEventListener("keydown", press, true);
      window.removeEventListener("keyup", release, true);
      window.removeEventListener("blur", forget);
    };
  }, [enabled]);
}
