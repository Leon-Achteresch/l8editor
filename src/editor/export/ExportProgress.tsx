import { errorMessage } from "@/lib/error-message";
import { Button } from "@/components/ui/button";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { exportProgressDetails } from "./lib/export-progress";
import { ExportQueueSummary } from "./ExportQueueSummary";
import { ExportResultActions } from "./ExportResultActions";
import type { ExportProgressProps } from "./types/progress";

export function ExportProgress({ queue, execute, onReport }: ExportProgressProps) {
  const [stopping, setStopping] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const client = useQueryClient();
  if (!queue.rendering && !queue.items.length) return null;
  const { heading, fraction, details } = exportProgressDetails(queue);
  return (
    <section className="export-progress" aria-label="Exportstatus">
      {queue.rendering ? (
        <>
          <div className="export-progress-heading">
            <strong role="status">{heading}</strong>
            <Button
              variant="outline"
              size="sm"
              disabled={stopping}
              onClick={async () => {
                setStopping(true);
                setError(null);
                try {
                  if (!(await execute("renderQueue.stop")))
                    setError("Export konnte nicht gestoppt werden.");
                  await client.invalidateQueries({
                    queryKey: ["engine", "render-queue"],
                  });
                } catch (cause) {
                  setError(errorMessage(cause, "Export konnte nicht gestoppt werden."));
                } finally {
                  setStopping(false);
                }
              }}
            >
              {stopping ? "Wird gestoppt …" : "Stoppen"}
            </Button>
          </div>
          <progress aria-label="Exportfortschritt" max={1} value={fraction} />
          <p>{details && <>{details} · </>}Du kannst diesen Dialog schließen.</p>
        </>
      ) : <><ExportQueueSummary items={queue.items} onReport={onReport} /><ExportResultActions items={queue.items} /></>}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
