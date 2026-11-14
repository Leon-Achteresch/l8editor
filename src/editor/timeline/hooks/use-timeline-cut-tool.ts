import { errorMessage } from "@/lib/error-message";
import { timelineCutBatch } from "../lib/cut-batch";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { TIMELINE_TOOL_EVENT } from "../lib/timeline-tool-event";
import { useEditorVisible } from "../../hooks/use-editor-visible";
import type { TimelineCutController, TimelineCutPosition } from "../types/cut-tool";
import type { TimelineWorkspaceProps } from "../types/workspace";

export function useTimelineCutTool({ comp, busy, execute, time, view }: Pick<TimelineWorkspaceProps, "comp" | "busy" | "execute" | "time" | "view">): TimelineCutController {
  const [activeComp, setActiveComp] = useState<number | null>(null);
  const [pendingCut, setPendingCut] = useState<TimelineCutPosition | null>(null);
  const [error, setError] = useState<string | null>(null);
  const cutting = useRef(false);
  const source = useRef({ comp: comp?.id });
  if (source.current.comp !== comp?.id) source.current = { comp: comp?.id };
  const feedbackSource = useRef(source.current);
  const visible = useEditorVisible();
  const available = Boolean(comp) && view !== "render";
  const cutMode = available && activeComp === comp?.id;
  const activate = () => { if (comp && available) { setActiveComp(comp.id); setError(null); } };
  const select = () => { setActiveComp(null); setError(null); };
  useEffect(() => {
    const handle = (event: Event) => {
      if (!visible || !(event instanceof CustomEvent)) return;
      if (event.detail === "editor.cutTool" && comp && available) { setActiveComp(comp.id); setError(null); }
      if (event.detail === "editor.selectTool" || event.detail === "editor.cancelCut") { setActiveComp(null); setError(null); }
    };
    document.addEventListener(TIMELINE_TOOL_EVENT, handle);
    return () => document.removeEventListener(TIMELINE_TOOL_EVENT, handle);
  }, [visible, comp, available]);
  const onCut = async (id: number, at: number) => {
    const layer = comp?.layers.find((item) => item.id === id);
    if (!comp || !cutMode || busy || cutting.current || !layer || layer.switches?.locked || !Number.isFinite(at) || at <= layer.in || at >= layer.out) return;
    const requestSource = source.current;
    feedbackSource.current = requestSource;
    cutting.current = true;
    setPendingCut({ layer: id, time: at });
    setError(null);
    try {
      const success = await execute("engine.batch", timelineCutBatch(comp, id, at, time));
      if (!success && source.current === requestSource) setError("Schnitt fehlgeschlagen. Erneut versuchen.");
    } catch (cause) {
      if (source.current === requestSource) setError(errorMessage(cause, "Schnitt fehlgeschlagen. Erneut versuchen."));
    } finally { cutting.current = false; setPendingCut(null); }
  };
  const latestCut = useRef(onCut);
  useLayoutEffect(() => { latestCut.current = onCut; });
  const stableCut = useCallback((id: number, at: number) => { void latestCut.current(id, at); }, []);
  const currentFeedback = source.current === feedbackSource.current;
  return { available, cutMode, pendingCut: currentFeedback ? pendingCut : null, error: currentFeedback ? error : null, activate, select, onCut: stableCut };
}
