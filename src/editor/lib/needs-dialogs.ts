import type { EditorWorkspaceState } from "../types/editor-workspace";

export function needsDialogs({ snapshot, overviewOpen, exportOpen, variantsOpen, expressionSearchOpen, request, incomingHandover, handover, interchange, audioKeys, keyAssist, lottieExportReport, projectOpenReport, tool, addonDialog }: EditorWorkspaceState) {
  return Boolean(snapshot?.project.path) || overviewOpen || exportOpen || variantsOpen || expressionSearchOpen || handover.open || interchange.open || audioKeys.open || keyAssist.open || addonDialog.browsing
    || Boolean(request ?? tool ?? incomingHandover ?? lottieExportReport ?? projectOpenReport ?? addonDialog.target);
}
