import { mayLeaveWorkspace } from "./leave-workspace";
import { useStudioLayoutStore } from "./studio-layout-store";

export async function showConversation() {
  const { narrow, narrowPreview, maximized, timeline, largeTimeline } = useStudioLayoutStore.getState();
  const covered = narrow === true && narrowPreview;
  const closesTimeline = maximized && largeTimeline && !timeline;
  if ((covered || closesTimeline) && !await mayLeaveWorkspace()) return false;
  useStudioLayoutStore.setState({ maximized: false, narrowPreview: narrowPreview && !covered });
  return true;
}
