import { useEffect, useLayoutEffect } from "react";
import { useRecordingStore } from "@/stores/recording-store";
import { mayLeaveWorkspace } from "../lib/leave-workspace";
import { useStudioLayoutStore } from "../lib/studio-layout-store";
import { NARROW_STUDIO, useMediaQuery } from "./use-media-query";
import { useStudioPanes } from "./use-studio-panes";

const settle = (narrow: boolean | null) => { useStudioLayoutStore.setState({ narrow }); };

export function useNarrowSwitch() {
  const measured = useMediaQuery(NARROW_STUDIO);
  const recording = useRecordingStore((state) => state.recording);
  const { narrow, preview } = useStudioPanes();
  useLayoutEffect(() => {
    settle(window.matchMedia(NARROW_STUDIO).matches);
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
