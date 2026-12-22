import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import { formatBytes, stepPercent } from "./lib/handover-format";
import type { HandoverProgressProps } from "./types/handover";

export function HandoverProgress({ label, step, onCancel }: HandoverProgressProps) {
  const percent = stepPercent(step);
  return <div className="handover-progress">
    <p><strong role="status">{label}</strong>{step && <span>{percent} % · {formatBytes(step.done)} von {formatBytes(step.total)}</span>}</p>
    <Progress aria-label={label} value={percent} />
    <DialogFooter><Button type="button" variant="outline" autoFocus onClick={onCancel}>Abbrechen</Button></DialogFooter>
  </div>;
}
