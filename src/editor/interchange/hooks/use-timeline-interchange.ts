import { useState } from "react";
import { errorMessage } from "@/lib/error-message";
import { chooseTimelineFile, chooseTimelineTarget, exportTimeline, importTimeline } from "../lib/timeline-interchange";
import { DEFAULT_TIMELINE_FORMAT, DEFAULT_TIMELINE_PRERENDER, timelineExtension } from "../lib/timeline-formats";
import type { TimelineInterchangeDialogProps, TimelineInterchangeReport } from "../types/timeline-interchange";

export function useTimelineInterchange({ mode, comp, execute }: Pick<TimelineInterchangeDialogProps, "mode" | "comp" | "execute">) {
  const [format, setFormat] = useState(DEFAULT_TIMELINE_FORMAT);
  const [prerender, setPrerender] = useState(DEFAULT_TIMELINE_PRERENDER);
  const [report, setReport] = useState<TimelineInterchangeReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const runImport = async (): Promise<TimelineInterchangeReport | null> => {
    const path = await chooseTimelineFile();
    if (!path) return null;
    const result = await importTimeline(path);
    await execute("project.summary");
    return { kind: "import", result };
  };
  const runExport = async (): Promise<TimelineInterchangeReport | null> => {
    if (!comp) throw new Error("Keine Komposition geöffnet.");
    const path = await chooseTimelineTarget(comp.name, timelineExtension(format));
    if (!path) return null;
    return { kind: "export", result: await exportTimeline({ comp: comp.id, path, format, prerender }) };
  };
  const start = async () => {
    if (pending) return;
    setPending(true);
    setError(null);
    try {
      const next = mode === "import" ? await runImport() : await runExport();
      if (next) setReport(next);
    } catch (cause) {
      setError(errorMessage(cause, mode === "import" ? "Import fehlgeschlagen." : "Export fehlgeschlagen."));
    } finally {
      setPending(false);
    }
  };
  return { format, setFormat, prerender, setPrerender, report, error, pending, start };
}
