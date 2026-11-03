export interface EditorDraftCommitRequest {
  respond: (result: Promise<boolean>) => void;
}
