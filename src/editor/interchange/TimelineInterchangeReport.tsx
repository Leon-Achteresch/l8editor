import { NetworkMediaFolders } from "../project/relink/NetworkMediaFolders";
import { TimelineInterchangeList } from "./TimelineInterchangeList";
import type { TimelineInterchangeReportProps } from "./types/timeline-interchange";

export function TimelineInterchangeReport({ report, generation, execute }: TimelineInterchangeReportProps) {
  if (report.kind === "import") {
    const { comps, missing, warnings } = report.result;
    return (
      <div className="interchange-report" role="status">
        <p>{comps.length === 1 ? "1 Komposition importiert." : `${comps.length} Kompositionen importiert.`}</p>
        <TimelineInterchangeList title="Fehlende Medien" items={missing} />
        {missing.length > 0 && <NetworkMediaFolders generation={generation} execute={execute} />}
        <TimelineInterchangeList title="Nicht übernommen" items={warnings} />
        {missing.length === 0 && warnings.length === 0 && <p>Alles übernommen.</p>}
      </div>
    );
  }
  const { path, clips, prerendered, warnings } = report.result;
  return (
    <div className="interchange-report" role="status">
      <p className="interchange-path">{path}</p>
      <p>{clips === 1 ? "1 Clip" : `${clips} Clips`}{prerendered.length > 0 ? ` · ${prerendered.length} vorgerendert` : ""}</p>
      <TimelineInterchangeList title="Nicht übertragen" items={warnings} />
      {warnings.length === 0 && <p>Alles übertragen.</p>}
    </div>
  );
}
