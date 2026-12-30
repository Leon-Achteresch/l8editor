import { samePath } from "../../lib/studio-lists";
import { useStudioStore } from "../../lib/studio-store";
import { useStudioLayoutStore } from "./studio-layout-store";
import { studioTarget } from "./studio-target";

export function followProject(path: string | null) {
  const changed = !samePath(path, useStudioLayoutStore.getState().seenProject);
  useStudioLayoutStore.setState({ seenProject: path });
  const state = useStudioStore.getState();
  if (!changed || path === null || useStudioLayoutStore.getState().opening !== null || state.run !== null || samePath(studioTarget(state)?.path ?? null, path)) return;
  const newest = state.projects.find((project) => samePath(project.path, path))?.threads
    .filter((thread) => !thread.archived && !thread.parent)
    .toSorted((left, right) => right.updatedAt - left.updatedAt).at(0);
  if (newest) void state.openThread(newest.id);
  else state.newThread(path);
}
