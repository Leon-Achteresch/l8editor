import { errorMessage } from "@/lib/error-message";
import { Button } from "@/components/ui/button";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import type { ExportProgressProps } from "./types/progress";

export function ExportProgress({ queue, execute }: ExportProgressProps) {
  const [stopping, setStopping] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const client = useQueryClient();
  const progress = queue.progress;
  const fraction = progress?.total
    ? Math.min(1, progress.done / progress.total)
    : 0;
  const latest = queue.items.at(-1);
  if (!queue.rendering && !latest) return null;
  return (
    <section className="export-progress" aria-label="Exportstatus">
      {queue.rendering ? (
        <>
          <div className="export-progress-heading">
            <strong role="status">
              Export läuft · {Math.round(fraction * 100)} %
            </strong>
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
          <p>
            {progress?.done ?? 0} / {progress?.total || "…"} Ausgabeframes · Du
            kannst diesen Dialog schließen.
          </p>
        </>
      ) : (
        <p role={latest?.status === "Failed" ? "alert" : "status"}>
          {latest?.compName}: {latest?.statusLabel}
          {latest?.failure ? ` · ${latest.failure}` : ""}
        </p>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
