import { useCallback, useState } from "react";
import { errorMessage } from "@/lib/error-message";
import { ProjectSaveError } from "@/features/desktop/lib/project-save-error";

export function useCollabAction() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = useCallback(async (work: () => Promise<unknown>) => {
    setPending(true);
    setError(null);
    try { await work(); return true; }
    catch (cause) { setError(cause instanceof ProjectSaveError ? cause.summary : errorMessage(cause, "Die gemeinsame Sitzung hat nicht geantwortet.")); return false; }
    finally { setPending(false); }
  }, []);
  return { pending, error, run };
}
