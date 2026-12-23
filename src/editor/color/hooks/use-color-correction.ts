import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { engineCall } from "../../lib/engine";
import { readColorState } from "../lib/color-state";
import type { ColorCorrectionOptions, PendingCorrection } from "../types/color";

const SAME_GESTURE_MS = 700;

export function useColorCorrection({ comp, layers, time, active, revision, execute }: ColorCorrectionOptions) {
  const [draft, setDraft] = useState<Record<string, number>>({});
  const waiting = useRef<PendingCorrection | null>(null);
  const sending = useRef(false);
  const gesture = useRef({ id: "", at: 0, run: 0 });
  const mounted = useRef(true);
  const query = useQuery({
    queryKey: ["engine", "color", comp, layers[0]],
    queryFn: async () => readColorState(await engineCall("color.state", { comp, layer: layers[0] })),
    enabled: active,
    retry: false,
    refetchOnWindowFocus: false,
    gcTime: 0,
  });
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const reload = useEffectEvent(() => { if (active && !sending.current) void query.refetch(); });
  useEffect(() => { reload(); }, [revision, time]);
  const send = async () => {
    if (sending.current) return;
    sending.current = true;
    try {
      while (waiting.current) {
        const { target, values } = waiting.current;
        waiting.current = null;
        await execute("color.adjust", { ...target, values, merge: `color:${gesture.current.run}` });
        if (mounted.current && !waiting.current) await query.refetch();
      }
    } finally {
      sending.current = false;
      if (mounted.current) setDraft({});
    }
  };
  const change = (id: string, value: number) => {
    const now = Date.now();
    const same = gesture.current.id === id && now - gesture.current.at < SAME_GESTURE_MS;
    gesture.current = { id, at: now, run: same ? gesture.current.run : now };
    setDraft((current) => ({ ...current, [id]: value }));
    const earlier = waiting.current?.target.layers.join() === layers.join() ? waiting.current.values : {};
    waiting.current = { target: { comp, layers }, values: { ...earlier, [id]: value } };
    void send();
  };
  return { state: query.data, failed: query.isError, reload: () => { void query.refetch(); }, draft, change };
}
