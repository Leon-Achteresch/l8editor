import { useMemo } from "react";
import { MotionDisclosure } from "@/components/interaction/MotionDisclosure";
import { exportQueueSummary } from "./lib/export-queue-summary";
import type { ExportQueueSummaryProps } from "./types/progress";

export function ExportQueueSummary({ items }: ExportQueueSummaryProps) {
  const { countsText, failures } = useMemo(() => exportQueueSummary(items), [items]);
  const first = items[0];
  if (!first) return null;
  if (items.length === 1) {
    return <p role={failures.length ? "alert" : "status"}>
      {first.compName ?? `Auftrag ${first.id}`}: {first.statusLabel}{first.failure && ` · ${first.failure}`}
    </p>;
  }
  return <>
    <p role={failures.length ? "alert" : "status"}>Renderliste · {countsText}{failures.length === 1 && <><br />{failures[0].text}</>}</p>
    {failures.length > 1 && <MotionDisclosure title="Fehlerdetails" lazy>
      <ul>{failures.map(failure => <li key={failure.id}>{failure.text}</li>)}</ul>
    </MotionDisclosure>}
  </>;
}
