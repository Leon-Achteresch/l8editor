import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { useAfterStart } from "@/hooks/use-after-start";

export function useShortcutsReady(connected: boolean) {
  const [keyPressed, setKeyPressed] = useState(false);
  const ready = useAfterStart(connected, connected && keyPressed);
  useEffect(() => {
    if (!connected || ready) return;
    const registerBeforeTheKeyArrives = () => flushSync(() => setKeyPressed(true));
    window.addEventListener("keydown", registerBeforeTheKeyArrives, { capture: true, once: true });
    return () => window.removeEventListener("keydown", registerBeforeTheKeyArrives, { capture: true });
  }, [connected, ready]);
  return ready;
}
