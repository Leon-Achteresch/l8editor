import { visibleName } from "@/lib/visible-text";
import { isGuest, useCollabStore } from "../lib/collab-store";

export function useSharedProjectName() {
  const name = useCollabStore((state) => isGuest(state) ? state.status.project : null);
  return name && visibleName(name);
}
