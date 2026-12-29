import { useEffect } from "react";
import { toast } from "@/lib/toast";
import { clipErrorText, isHarmless } from "../lib/clip-error-texts";
import { editorErrorMessage } from "../lib/editor-error-message";

const HINT_ID = "editor-hint";

export function useErrorHint(error: string | null) {
  const summary = error && isHarmless(error) ? editorErrorMessage(error).summary : null;
  const hint = error && summary === clipErrorText(error) ? summary : null;
  useEffect(() => { if (hint) toast.info(hint, { id: HINT_ID }); }, [hint]);
  return hint !== null;
}
