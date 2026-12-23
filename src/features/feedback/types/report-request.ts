export interface ReportRequest {
  error: string | null;
  withoutAi?: boolean;
}

export interface ReportRequestNoticeProps {
  request: ReportRequest;
}
