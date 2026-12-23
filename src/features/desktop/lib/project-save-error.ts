import { errorMessage } from "@/lib/error-message";
import { editorErrorMessage } from "@/editor/lib/editor-error-message";

export class ProjectSaveError extends Error {
  readonly summary: string;

  constructor(cause: unknown) {
    super(errorMessage(cause, "Das Projekt konnte nicht gespeichert werden."), { cause });
    this.name = "ProjectSaveError";
    this.summary = editorErrorMessage(this.message).summary;
  }
}
