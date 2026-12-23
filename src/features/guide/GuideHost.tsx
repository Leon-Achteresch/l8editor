import { useEditorVisible } from "@/editor/hooks/use-editor-visible";
import { GuideOverlay } from "./GuideOverlay";
import { useFirstSteps } from "./hooks/use-first-steps";
import { useGuideWorld } from "./hooks/use-guide-world";
import type { GuideHostProps } from "./types/guide-view";

export function GuideHost(props: GuideHostProps) {
  const visible = useEditorVisible();
  useFirstSteps(props.execute);
  const { run, world } = useGuideWorld(props);
  return visible && run && world ? <GuideOverlay key={run.id} run={run} world={world} /> : null;
}
