import { useEffect, useEffectEvent } from "react";
import { matchesPaletteShortcut, OPEN_OVERLAY } from "@/components/motion/lib/palette-shortcut";

export function useAppShortcut(shortcut: string, run: () => void, enabled = true) {
  const onPress = useEffectEvent(run);
  useEffect(() => {
    if (!enabled) return;
    const listen = (event: KeyboardEvent) => {
      if (!matchesPaletteShortcut(event, shortcut) || document.querySelector(OPEN_OVERLAY)) return;
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) onPress();
    };
    window.addEventListener("keydown", listen, true);
    return () => window.removeEventListener("keydown", listen, true);
  }, [shortcut, enabled]);
}
