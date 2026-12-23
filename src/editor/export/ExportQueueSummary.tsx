import { useEffect, useMemo } from "react";
import { recordError } from "@/features/errors/lib/error-log";
import { ReportProblemButton } from "@/features/feedback/ReportProblemButton";
import { MotionDisclosure } from "@/components/interaction/MotionDisclosure";
import { exportQueueSummary } from "./lib/export-queue-summary";
import type { ExportQueueSummaryProps } from "./types/progress";

export function ExportQueueSummary({ items, onReport }: ExportQueueSummaryProps) {
  const { countsText, failures } = useMemo(() => exportQueueSummary(items), [items]);
  const failed = failures.map((failure) => failure.text).join("\n");
  useEffect(() => { if (failed) recordError(failed); }, [failed]);
  const first = items[0];
  if (!first) return null;
  const report = failed && <ReportProblemButton error={failed} onReport={onReport} />;
  if (items.length === 1) {
    return <>
      <p role={failures.length ? "alert" : "status"}>
        {first.compName ?? `Auftrag ${first.id}`}: {first.statusLabel}{first.failure && ` · ${first.failure}`}
      </p>
      {report}
    </>;
  }
  return <>
    <p role={failures.length ? "alert" : "status"}>Renderliste · {countsText}{failures.length === 1 && <><br />{failures[0].text}</>}</p>
    {failures.length > 1 && <MotionDisclosure title="Fehlerdetails" lazy>
      <ul>{failures.map(failure => <li key={failure.id}>{failure.text}</li>)}</ul>
    </MotionDisclosure>}
    {report}
  </>;
}
