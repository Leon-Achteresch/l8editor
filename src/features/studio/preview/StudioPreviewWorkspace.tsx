import { useEffect, useEffectEvent, useMemo, useRef } from "react";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable";
import { RecordingPopover } from "@/editor/recording/RecordingPopover";
import { TimelineWorkspace } from "@/editor/timeline/TimelineWorkspace";
import { useTimelineCutTool } from "@/editor/timeline/hooks/use-timeline-cut-tool";
import { TimelineViewContext } from "@/editor/timeline/lib/timeline-view-context";
import { CompositionViewer } from "@/editor/viewer/CompositionViewer";
import { PreviewControls } from "@/editor/viewer/PreviewControls";
import { useStudioStore } from "../lib/studio-store";
import { useStudioColumns } from "../shell/hooks/use-studio-columns";
import { usePanelSize } from "../shell/hooks/use-panel-size";
import { useNoteEditor } from "./hooks/use-note-editor";
import { usePicturePin } from "./hooks/use-picture-pin";
import { studioCompositions } from "./lib/studio-compositions";
import { StudioCompositionSelect } from "./StudioCompositionSelect";
import { StudioNoteBar } from "./StudioNoteBar";
import { StudioNotePins } from "./StudioNotePins";
import { StudioVideoLength } from "./StudioVideoLength";
import type { StudioWorkspaceProps } from "./types/studio-preview";

const STAGE_HEIGHT = { defaultSize: "62%", minSize: 240 } as const;
const TIMELINE_HEIGHT = { defaultSize: "38%", minSize: 140 } as const;
const VIEW = "tracks";

export function StudioPreviewWorkspace({ workspace, timelineSession }: StudioWorkspaceProps) {
  const {
    execute, snapshot, frame, busy, timelineBusy, comp, previewRevision, projectGeneration, create, demo, scrub, pinnedAway, playing, togglePlayback,
    surface, clock, cache, previewClock, commands, runCommand, recordingOpen, setRecordingOpen, addonDialog,
  } = workspace;
  const root = useRef<HTMLDivElement>(null);
  const { timeline } = usePanelSize();
  const rows = useStudioColumns(timeline ? ["studio-preview-stage", "studio-preview-timeline"] : ["studio-preview-stage"], "l8-studio-layout-rows");
  const time = snapshot?.project.time ?? 0;
  const cutTool = useTimelineCutTool({ comp: comp ?? null, busy: timelineBusy, execute, time, view: VIEW });
  const stopPlayback = useEffectEvent(() => { if (playing) togglePlayback("stop"); });
  useEffect(() => () => stopPlayback(), []);
  const editor = useNoteEditor({ comp: comp?.id ?? 0, onSeek: (at) => { stopPlayback(); void execute("time.set", { time: at }); } });
  const allNotes = useStudioStore((state) => state.draft.notes);
  const notes = useMemo(() => allNotes.filter((note) => note.comp === comp?.id), [allNotes, comp?.id]);
  const numbers = useMemo(() => new Map(allNotes.map((note, index) => [note.id, index + 1])), [allNotes]);
  const items = snapshot?.project.items;
  const compositions = useMemo(() => studioCompositions(items), [items]);
  const choosable = comp && compositions.videos.length + compositions.scenes.length > 1;
  const pin = usePicturePin(root, { comp: comp?.id ?? 0, shown: !pinnedAway, active: editor.edited !== null, width: comp?.width ?? 1, height: comp?.height ?? 1, onPin: editor.change });
  const scale = { duration: Math.max(comp?.duration ?? 1, 0.001), frameRate: comp?.frameRate || 30 };
  const place = { clock: previewClock ?? clock, time };
  return <div ref={root} className="studio-preview" data-pinning={editor.edited ? true : undefined} {...pin.handlers}>
    <ResizablePanelGroup {...rows} orientation="vertical" className="studio-preview-rows">
      <ResizablePanel id="studio-preview-stage" {...STAGE_HEIGHT} className="studio-preview-stage">
        <section className="composition-panel studio-panel" aria-label="Kompositionsvorschau">
          <CompositionViewer generation={projectGeneration} revision={previewRevision} comp={comp ?? null} pin={snapshot?.viewerPin} frame={frame} busy={busy} playback={surface}
            onCreate={create} onDemo={demo} layers={scrub?.active ? [] : snapshot?.viewer ?? []} selectedLayers={snapshot?.project.selectedLayers ?? []} time={time} execute={execute}
            cutTool={cutTool} layerTree={snapshot?.layer?.properties}
            title={choosable ? <StudioCompositionSelect {...compositions} comp={comp.id} disabled={busy} onOpen={(id) => void execute("comp.open", { comp: id })} /> : undefined} />
          <PreviewControls pinnedAway={pinnedAway} comp={comp ?? null} {...place} busy={busy} playing={playing} execute={execute} onPlayback={togglePlayback}
            recording={<>{comp && <StudioVideoLength seconds={comp.duration} frameRate={comp.frameRate} />}<RecordingPopover key={`recording:${projectGeneration}`} open={recordingOpen} onOpenChange={setRecordingOpen} comp={comp?.id ?? null} time={time} busy={busy} playing={playing} preparing={surface.preparing} clock={clock} execute={execute} onPlayback={togglePlayback} /></>} />
        </section>
        <StudioNoteBar editor={editor} notes={notes} numbers={numbers} {...place} {...scale} disabled={!comp || pinnedAway} />
      </ResizablePanel>
      {timeline && <><ResizableHandle className="studio-layout-separator" aria-label="Höhe Timeline" />
      <ResizablePanel id="studio-preview-timeline" {...TIMELINE_HEIGHT} className="studio-preview-timeline">
        <TimelineViewContext value={timelineSession.states}>
          <TimelineWorkspace key={`${timelineSession.generation}:${comp?.id ?? "empty"}`} view={VIEW} onViewChange={() => {}} commands={commands} onCommand={runCommand} cutTool={cutTool}
            onTemplates={addonDialog.browse} revision={previewRevision} comp={comp ?? null} time={time} selectedLayers={snapshot?.project.selectedLayers ?? []} selectedKeys={snapshot?.project.selectedKeys}
            busy={timelineBusy} scrub={scrub} execute={execute} clock={clock} cache={cache} />
        </TimelineViewContext>
      </ResizablePanel></>}
    </ResizablePanelGroup>
    {comp && <StudioNotePins stage={pin.stage} notes={notes} numbers={numbers} edited={editor.edited} {...place} {...scale} width={comp.width} height={comp.height} />}
  </div>;
}
