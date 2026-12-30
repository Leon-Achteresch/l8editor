import { Suspense } from "react";
import { useEditorVisible } from "@/editor/hooks/use-editor-visible";
import { usePropertyTextsReady } from "@/editor/inspector/hooks/use-property-texts-ready";
import { useFirstSteps } from "./hooks/use-first-steps";
import { useGuideWorld } from "./hooks/use-guide-world";
import { LazyGuideOverlay } from "./LazyGuideOverlay";
import type { GuideHostProps } from "./types/guide-view";

export function GuideHost(props: GuideHostProps) {
  const visible = useEditorVisible();
  useFirstSteps(props.execute);
  const textsReady = usePropertyTextsReady();
  const { run, world } = useGuideWorld({ ...props, snapshot: textsReady ? props.snapshot : null });
  return visible && run && world ? <Suspense fallback={null}><LazyGuideOverlay key={run.id} run={run} world={world} /></Suspense> : null;
}
