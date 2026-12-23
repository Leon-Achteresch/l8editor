import type { Dispatch, SetStateAction } from "react";

export interface TextDocumentInputProps {
  name: string;
  draft: string;
  busy: boolean;
  onChange: Dispatch<SetStateAction<string>>;
  onCommit: (draft: string) => void;
}
