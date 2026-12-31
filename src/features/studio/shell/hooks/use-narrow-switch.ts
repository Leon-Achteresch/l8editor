import { useEffect, useEffectEvent, useLayoutEffect } from "react";
import { useRecordingStore } from "@/stores/recording-store";
import { mayLeaveWorkspace } from "../lib/leave-workspace";
import { useStudioLayoutStore } from "../lib/studio-layout-store";
import { useMediaQuery } from "./use-media-query";
import { useNarrowQuery } from "./use-narrow-query";
import { useStudioPanes } from "./use-studio-panes";

const settle = (narrow: boolean | null) => { useStudioLayoutStore.setState({ narrow }); };

export function useNarrowSwitch() {
  const query = useNarrowQuery();
  const measured = useMediaQuery(query);
  const recording = useRecordingStore((state) => state.recording);
  const { narrow, preview } = useStudioPanes();
  const startsNarrow = useEffectEvent(() => window.matchMedia(query).matches);
  useLayoutEffect(() => {
    settle(startsNarrow());
    return () => settle(null);
  }, []);
  useEffect(() => {
    if (measured === narrow || recording) return;
    if (!preview) { settle(measured); return; }
    let current = true;
    void mayLeaveWorkspace().then((allowed) => { if (current && allowed) settle(measured); });
    return () => { current = false; };
  }, [measured, narrow, preview, recording]);
}
