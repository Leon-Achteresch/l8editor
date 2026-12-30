import { mayLeaveWorkspace } from "../lib/leave-workspace";
import { useStudioLayoutStore } from "../lib/studio-layout-store";

export function usePanelSize() {
  const maximized = useStudioLayoutStore((state) => state.maximized);
  const timeline = useStudioLayoutStore((state) => state.maximized ? state.largeTimeline : state.timeline);
  const change = useStudioLayoutStore.setState;
  const toggleTimeline = async () => {
    if (timeline && !await mayLeaveWorkspace()) return;
    change(maximized ? { largeTimeline: !timeline } : { timeline: !timeline });
  };
  const toggleSize = async () => {
    if (!maximized && timeline && !await mayLeaveWorkspace()) return;
    change({ maximized: !maximized, largeTimeline: false });
  };
  return { maximized, timeline, toggleTimeline: () => void toggleTimeline(), toggleSize: () => void toggleSize() };
}
