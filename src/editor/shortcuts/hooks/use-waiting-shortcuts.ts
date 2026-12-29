import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { WaitingShortcut, WaitingShortcutsOptions } from "../types/waiting-shortcut";

export const LONGEST_WAIT_MS = 1500;
const LAST_IN_LINE = /^(file|playback)\./;

export function useWaitingShortcuts({ busy, playing, running, onReady }: WaitingShortcutsOptions) {
  const waiting = useRef<WaitingShortcut[]>([]);
  const [settled, setSettled] = useState(0);
  const run = useEffectEvent(() => {
    if (playing) waiting.current = [];
    if (busy || running?.get()) return;
    const next = waiting.current.shift();
    if (!next) return;
    if (performance.now() - next.pressedAt <= LONGEST_WAIT_MS) {
      onReady(next);
      if (LAST_IN_LINE.test(next.binding.command)) waiting.current = [];
    }
    if (waiting.current.length) setSettled((count) => count + 1);
  });
  useEffect(() => { run(); }, [busy, playing, settled]);
  useEffect(() => running?.subscribe(() => {
    if (waiting.current.length && !running.get()) setSettled((count) => count + 1);
  }), [running]);
  useEffect(() => {
    const forget = () => { waiting.current = []; };
    window.addEventListener("pointerdown", forget, true);
    return () => window.removeEventListener("pointerdown", forget, true);
  }, []);
  return {
    any: () => waiting.current.length > 0,
    add: (shortcut: Omit<WaitingShortcut, "pressedAt">) => { if (!playing) waiting.current.push({ ...shortcut, pressedAt: performance.now() }); },
  };
}
