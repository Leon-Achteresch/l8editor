import { useChatPanelStore } from "@/stores/chat-panel-store";
import { useFeedbackStore } from "./feedback-store";
import type { ReportRequest } from "../types/report-request";

export function startReport(request: ReportRequest) {
  useFeedbackStore.getState().start(request);
  useChatPanelStore.getState().setOpen(true);
}
