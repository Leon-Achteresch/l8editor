import { GlossaryTerm } from "@/components/glossary/GlossaryTerm";
import { useEditorDraftCommit } from "../hooks/use-editor-draft-commit";
import { RoundedNumberInput } from "@/components/interaction/RoundedNumberInput";
import { StudioSelect } from "@/components/interaction/StudioSelect";
import { useClipSettings } from "./hooks/use-clip-settings";
import { Button } from "@/components/ui/button";
import { TimelineClipTime } from "./TimelineClipTime";
import type { TimelineClipSettingsProps } from "./types/timeline-track";

export function TimelineClipSettings(props: TimelineClipSettingsProps) {
  const { clip, duration, frameRate, clipTime } = props;
  const { reach, track, setTrack, start, setStart, end, setEnd, trackOptions, validation, validationRejected, disabled, dirty, error, save } = useClipSettings(props);
  const formRef = useEditorDraftCommit(dirty, save);
  return <><form ref={formRef} noValidate data-editor-draft data-editor-draft-dirty={dirty || undefined} className="timeline-clip-settings" aria-label="Clip bearbeiten" onSubmit={(event) => {
    event.preventDefault();
    void save();
  }}>
    <strong>{clip.name}</strong>
    <label><GlossaryTerm>Spur</GlossaryTerm><StudioSelect aria-label="Clip-Spur" value={track} disabled={disabled} onValueChange={setTrack} options={trackOptions} /></label>
    <label>Anfang<RoundedNumberInput data-studio-control="field" aria-label="Clip-Anfang" min={0} max={duration} step={1 / frameRate} value={Number.isNaN(start) ? "" : start} readOnly={disabled} onChange={(event) => setStart(event.target.valueAsNumber)} /></label>
    <label>Ende<RoundedNumberInput data-studio-control="field" aria-label="Clip-Ende" min={0} max={reach} step={1 / frameRate} value={Number.isNaN(end) ? "" : end} readOnly={disabled} onChange={(event) => setEnd(event.target.valueAsNumber)} /></label>
    <span>s</span><Button variant="secondary" type="submit" size="sm" disabled={disabled || Boolean(validation) || !dirty}>Übernehmen</Button>
    {validation ? <span role={validationRejected ? "alert" : "status"} title={validation}>{validation}</span>
      : error && <span role="alert" title={error}>{error}</span>}
  </form>
  {clipTime && <TimelineClipTime clip={clip} comp={clipTime.comp} execute={clipTime.execute} disabled={disabled || dirty} />}
  </>;
}
