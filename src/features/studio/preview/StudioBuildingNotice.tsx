import { useState } from "react";
import { Button } from "@/components/ui/button";
import { formatDuration } from "../chat/lib/format-duration";
import { useElapsed } from "../chat/hooks/use-elapsed";
import { runLabel } from "../chat/lib/run-label";
import { runWith } from "../lib/studio-runs";
import { useStudioStore } from "../lib/studio-store";
import { StudioHalftone } from "../shell/StudioHalftone";
import type { StudioBuildingNoticeProps } from "./types/studio-preview";
import "../chat/studio-run-status.css";

const HORIZON_COLUMNS = 64;

export function StudioBuildingNotice({ answer, busy, onOpen }: StudioBuildingNoticeProps) {
  const [stopping, setStopping] = useState(false);
  const run = useStudioStore((state) => runWith(state, answer));
  const thread = useStudioStore((state) => run ? state.threads[run.thread] : undefined);
  const stopThread = useStudioStore((state) => state.stopThread);
  const elapsed = useElapsed(run?.startedAt ?? null);
  if (!run || !thread) return null;
  const image = thread.versions.findLast((version) => version.image)?.image;
  const stopAndOpen = async () => {
    setStopping(true);
    await stopThread(thread.id);
    if (thread.project !== null) onOpen(thread.project);
  };
  return <section className="studio-panel studio-preview-notice" aria-label="Vorschau">
    <div className="studio-preview-blank" data-building="">{image ? <img src={image} alt="Letzte Version" /> : <StudioHalftone picture="horizon" columns={HORIZON_COLUMNS} />}</div>
    <strong>Wird gerade gebaut</strong>
    <p><span className="studio-shimmer">{runLabel(run, thread)}</span> <time>{formatDuration(elapsed)}</time></p>
    <Button variant="secondary" disabled={busy || stopping || run.stopping} onClick={() => void stopAndOpen()}>{stopping ? "Wird gestoppt …" : "Antwort stoppen und öffnen"}</Button>
  </section>;
}
