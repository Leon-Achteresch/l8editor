import { Button } from "@/components/ui/button";
import { StudioSelect } from "@/components/interaction/StudioSelect";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { TimelineInterchangeReport } from "./TimelineInterchangeReport";
import { useTimelineInterchange } from "./hooks/use-timeline-interchange";
import { TIMELINE_FORMATS, TIMELINE_PRERENDER_OPTIONS } from "./lib/timeline-formats";
import type { TimelineInterchangeDialogProps } from "./types/timeline-interchange";
import "../export/export.css";
import "./interchange.css";

export function TimelineInterchangeDialog(props: TimelineInterchangeDialogProps) {
  const state = useTimelineInterchange(props);
  const importing = props.mode === "import";
  const title = importing ? "Schnittliste importieren" : "Schnittliste exportieren";
  const description = importing
    ? "Final Cut Pro XML, FCPXML, OpenTimelineIO, EDL, AAF oder OMF als Komposition öffnen."
    : `„${props.comp?.name ?? "Komposition"}“ für andere Schnittprogramme speichern.`;
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="export-dialog interchange-dialog">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {state.report ? (
          <>
            <TimelineInterchangeReport report={state.report} />
            <div className="export-footer">
              <span />
              <Button type="button" onClick={() => props.onOpenChange(false)}>Schließen</Button>
            </div>
          </>
        ) : (
          <form onSubmit={(event) => { event.preventDefault(); void state.start(); }}>
            {!importing && (
              <fieldset disabled={state.pending} className="export-main-fields">
                <label className="export-field">
                  Format
                  <StudioSelect aria-label="Format" value={state.format} options={TIMELINE_FORMATS} onValueChange={state.setFormat} />
                </label>
                <label className="export-field">
                  Nicht übertragbare Ebenen
                  <StudioSelect aria-label="Nicht übertragbare Ebenen" value={state.prerender} options={TIMELINE_PRERENDER_OPTIONS} onValueChange={state.setPrerender} />
                </label>
              </fieldset>
            )}
            <div className="export-footer">
              {state.error ? <p role="alert" className="export-error">{state.error}</p> : <span />}
              <Button type="submit" disabled={state.pending || (!importing && !props.comp)}>
                {state.pending ? (importing ? "Wird importiert …" : "Wird exportiert …") : (importing ? "Datei wählen …" : "Exportieren …")}
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
