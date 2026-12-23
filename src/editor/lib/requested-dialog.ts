import type { EditorWorkspaceState } from "../types/editor-workspace";

export function hasRequestedDialog({ overviewOpen, exportOpen, variantsOpen, expressionSearchOpen, request, incomingHandover, handover, interchange, audioKeys, keyAssist, lottieExportReport, projectOpenReport, tool, addonDialog }: EditorWorkspaceState) {
  return overviewOpen || exportOpen || variantsOpen || expressionSearchOpen || handover.open || interchange.open || audioKeys.open || keyAssist.open || addonDialog.browsing
    || Boolean(request ?? tool ?? incomingHandover ?? lottieExportReport ?? projectOpenReport ?? addonDialog.target);
}
