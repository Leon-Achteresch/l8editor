import { lazy, Suspense } from "react";
import { useEditorSettings } from "@/stores/editor-settings-store";
import { isRunning, useCollabStore } from "./lib/collab-store";
import type { CollabHostProps } from "./types/view";

const CollabSession = lazy(() => import("./CollabSession"));

export function CollabHost(props: CollabHostProps) {
  const enabled = useEditorSettings((state) => state.general.collaboration);
  const running = useCollabStore(isRunning);
  return enabled || running ? <Suspense fallback={null}><CollabSession {...props} /></Suspense> : null;
}
