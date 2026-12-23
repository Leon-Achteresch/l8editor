import { Suspense } from "react";
import { AnimatePresence } from "motion/react";
import { AddonPickerDialog } from "./addons/AddonPickerDialog";
import { LazyAddonDialog } from "./addons/LazyAddonDialog";
import { AudioKeyframesDialog } from "./animation/audio/AudioKeyframesDialog";
import { CompositionCreateDialog } from "./composition/CompositionCreateDialog";
import { LottieExportNotice } from "./export/LottieExportNotice";
import { ProjectExportDialog } from "./export/ProjectExportDialog";
import { ExpressionSearchPalette } from "./expression-search/ExpressionSearchPalette";
import { AcceptHandoverDialog } from "./handover/AcceptHandoverDialog";
import { HandoverDialog } from "./handover/HandoverDialog";
import { HandoverNotice } from "./handover/HandoverNotice";
import { TimelineInterchangeDialog } from "./interchange/TimelineInterchangeDialog";
import { KeyframeAssistDialog } from "./keyframes/assist/KeyframeAssistDialog";
import { ProjectOverview } from "./overview/ProjectOverview";
import { ProjectOpenNotice } from "./project/ProjectOpenNotice";
import { ShortcutDialog } from "./shortcuts/ShortcutDialog";
import { LazyEditorToolDialog } from "./tools/LazyEditorToolDialog";
import { VariantsDialog } from "./variants/VariantsDialog";
import type { EditorDialogsProps } from "./types/editor-workspace";

export function EditorDialogs({ workspace }: EditorDialogsProps) {
  const {
    execute, snapshot, comp, active, busy, error, previewRevision, projectGeneration, create, request, setRequest,
    overviewOpen, setOverviewOpen, overviewNotice, exportOpen, setExportOpen, variantsOpen, setVariantsOpen,
    interchange, setInterchangeOpen, audioKeys, setAudioKeysOpen, keyAssist, setKeyAssistOpen,
    handover, setHandoverOpen, incomingHandover, closeIncomingHandover,
    expressionSearchOpen, setExpressionSearchOpen, revealExpression, lottieExportReport, projectOpenReport, tool, closeTool, addonDialog,
  } = workspace;
  return <>
    <ProjectOverview open={overviewOpen} notice={overviewNotice} onOpenChange={setOverviewOpen} snapshot={snapshot} busy={busy} engineError={error} execute={execute} onCreate={create} onRequest={setRequest} />
    <ExpressionSearchPalette key={`expressions:${projectGeneration}:${snapshot?.project.path ?? ""}`} open={expressionSearchOpen} onOpenChange={setExpressionSearchOpen}
      projectGeneration={projectGeneration} projectPath={snapshot?.project.path ?? null} revision={previewRevision} busy={busy} execute={execute} onReveal={revealExpression} />
    <ProjectExportDialog key={projectGeneration} open={exportOpen} onOpenChange={setExportOpen}
      engineError={error} project={snapshot?.project ?? null} comp={comp ?? null} busy={busy} execute={execute} />
    <VariantsDialog key={`variants:${projectGeneration}`} open={variantsOpen} onOpenChange={setVariantsOpen} project={snapshot?.project ?? null} comp={comp ?? null} />
    <TimelineInterchangeDialog key={`interchange:${projectGeneration}:${interchange.run}`} mode={interchange.mode} open={interchange.open} onOpenChange={setInterchangeOpen}
      comp={comp ?? null} generation={projectGeneration} execute={execute} />
    <AudioKeyframesDialog key={`audio-keys:${projectGeneration}:${audioKeys.run}`} open={audioKeys.open} onOpenChange={setAudioKeysOpen}
      comp={comp ?? null} selectedLayers={snapshot?.project.selectedLayers ?? []} execute={execute} />
    <KeyframeAssistDialog key={`key-assist:${projectGeneration}:${keyAssist.run}`} mode={keyAssist.mode} open={keyAssist.open} onOpenChange={setKeyAssistOpen}
      selectedKeyCount={snapshot?.project.selectedKeys?.length ?? 0} execute={execute} />
    <HandoverDialog key={`handover:${handover.run}`} open={handover.open} onOpenChange={setHandoverOpen} />
    {incomingHandover && <AcceptHandoverDialog key={incomingHandover} path={incomingHandover} execute={execute} onClose={closeIncomingHandover} />}
    {tool && <Suspense fallback={null}><LazyEditorToolDialog key={`tool:${projectGeneration}`} tool={tool} comp={comp ?? null} project={snapshot?.project ?? null} busy={busy} execute={execute} onClose={closeTool} /></Suspense>}
    <AddonPickerDialog open={addonDialog.browsing} onOpenChange={addonDialog.setBrowsing} onOpen={addonDialog.open} />
    {addonDialog.target && <LazyAddonDialog key={projectGeneration} target={addonDialog.target} start={{ comp: active ? snapshot?.comp?.id ?? null : null }} items={snapshot?.project.items ?? []} busy={busy} engineError={error} execute={execute} onClose={addonDialog.close} />}
    <AnimatePresence>
      {request?.command === "comp.new" && <CompositionCreateDialog key="comp-new" busy={busy} execute={execute} onClose={() => setRequest(null)} />}
    </AnimatePresence>
    {request && request.command !== "comp.new" && (
      <ShortcutDialog
        key={request.key}
        binding={request}
        engineError={error}
        busy={busy}
        execute={execute}
        onClose={() => setRequest(null)}
      />
    )}
    {lottieExportReport && <LottieExportNotice key={`lottie:${projectGeneration}:${lottieExportReport.actionId}`} result={lottieExportReport.result} />}
    {projectOpenReport && <ProjectOpenNotice key={`open:${projectGeneration}`} report={projectOpenReport} generation={projectGeneration} execute={execute} />}
    {projectOpenReport && <HandoverNotice key={`handed:${projectGeneration}`} path={projectOpenReport.path} />}
  </>;
}
