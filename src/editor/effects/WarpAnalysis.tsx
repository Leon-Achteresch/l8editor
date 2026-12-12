import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useWarpAnalysis } from "./hooks/use-warp-analysis";
import { warpPercent, warpStepLabel } from "./lib/warp-analysis";
import type { WarpAnalysisProps } from "./types/warp-analysis";
import "./warp-analysis.css";

export function WarpAnalysis(props: WarpAnalysisProps) {
  const warp = useWarpAnalysis(props);
  const percent = warpPercent(warp.status?.progress ?? null);
  const summary = warp.status?.analyzed ? `Analysiert · ${warp.status.frames ?? 0} Frames` : "Noch nicht analysiert";
  if (warp.running) {
    return <div className="warp-analysis" role="group" aria-label="Stabilisierung">
      <div className="warp-analysis-row">
        <span role="status">{warpStepLabel(warp.status?.progress ?? null)} … {percent} %</span>
        <Button size="xs" variant="ghost" disabled={warp.cancelling} onClick={() => void warp.cancel()}>Abbrechen</Button>
      </div>
      <Progress value={percent} aria-label="Fortschritt der Analyse" />
    </div>;
  }
  return <div className="warp-analysis" role="group" aria-label="Stabilisierung">
    <div className="warp-analysis-row">
      <span>{summary}</span>
      <Button size="xs" variant="secondary" disabled={props.context.busy || props.context.locked} onClick={() => void warp.start()}>
        {warp.status?.analyzed ? "Neu analysieren" : "Analysieren"}
      </Button>
    </div>
    {warp.error && <p className="warp-analysis-error" role="alert">{warp.error}</p>}
  </div>;
}
