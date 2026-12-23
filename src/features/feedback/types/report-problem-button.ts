import type { ReportRequest } from "./report-request";

export interface ReportProblemButtonProps extends ReportRequest {
  onReport?: () => void;
}
