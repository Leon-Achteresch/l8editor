export interface DocumentUpload {
  content: string;
  operation: string;
  baseRevision: number;
}

export interface SyncedDocument {
  key: string;
  content: string;
  revision: number;
  operation: string;
  updatedAt?: number;
}

export interface LocalDocument extends SyncedDocument {
  owner: string;
  pending: boolean;
  upload?: DocumentUpload;
}

export interface DocumentAcknowledgement {
  revision: number;
}
export interface DocumentStore {
  list(owner: string): Promise<LocalDocument[]>;
  put(document: LocalDocument): Promise<void>;
}
