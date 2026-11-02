import { useRef, useState } from "react";
import { useHotkeys } from "@tanstack/react-hotkeys";
import { editorOwnsKeyboard } from "../../lib/shortcuts";
import type { TimelineWorkspaceProps } from "../types/workspace";

export function useTimelineCutTool({ comp, busy, execute, time, view }: TimelineWorkspaceProps) {
  const [activeComp, setActiveComp] = useState<number | null>(null);
  const cutting = useRef(false);
  const available = Boolean(comp) && view !== "render";
  const cutMode = available && activeComp === comp?.id;
  const activate = () => { if (comp && !busy) setActiveComp(comp.id); };
  useHotkeys([
    { hotkey: "C", callback: () => { if (editorOwnsKeyboard()) activate(); }, options: { enabled: available && !busy } },
    ...(["V", "Escape"] as const).map((hotkey) => ({ hotkey, callback: () => { if (editorOwnsKeyboard()) setActiveComp(null); }, options: { enabled: cutMode } })),
  ], { ignoreInputs: true, preventDefault: true });
  const onCut = async (id: number, at: number) => {
    const layer = comp?.layers.find((item) => item.id === id);
    if (!cutMode || busy || cutting.current || !layer || layer.switches?.locked || !Number.isFinite(at) || at <= layer.in || at >= layer.out) return;
    cutting.current = true;
    try {
      await execute("engine.batch", { label: "Clip schneiden", atomic: true, steps: [
        { command: "time.set", params: { time: at } },
        { command: "edit.splitLayer", params: { layers: [id] } },
        { command: "time.set", params: { time } },
      ] });
    } finally { cutting.current = false; }
  };
  return { cutMode, onCut: (id: number, at: number) => { void onCut(id, at); }, toggle: () => { if (cutMode) setActiveComp(null); else activate(); } };
}
