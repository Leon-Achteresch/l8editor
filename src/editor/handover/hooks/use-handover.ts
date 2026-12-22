import { useState } from "react";
import { save } from "@tauri-apps/plugin-dialog";
import { useQuery } from "@tanstack/react-query";
import { errorMessage } from "@/lib/error-message";
import { HANDOVER_EXTENSION } from "@/features/desktop/lib/project-files";
import { cancelHandover, packHandover, readHandoverOverview } from "../lib/handover-api";
import { handoverFileName } from "../lib/handover-format";
import type { HandoverNoteContent, HandoverStep } from "../types/handover";

const EMPTY_NOTE: HandoverNoteContent = { from: "", status: "", open: "", contact: "" };
const FAILED = "Die Übergabe ist fehlgeschlagen.";

export function useHandover(open: boolean) {
  const [usedOnly, setUsedOnly] = useState(true);
  const [note, setNote] = useState(EMPTY_NOTE);
  const [pending, setPending] = useState(false);
  const [step, setStep] = useState<HandoverStep | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<{ path: string; bytes: number } | null>(null);
  const overview = useQuery({
    queryKey: ["handover-overview", usedOnly], queryFn: () => readHandoverOverview(usedOnly),
    enabled: open, networkMode: "always", retry: false, staleTime: 0, gcTime: 0, refetchOnWindowFocus: false,
  });

  const start = async () => {
    if (!overview.data || pending) return;
    setPending(true);
    setError(null);
    try {
      const path = await save({
        title: "Übergabe speichern", defaultPath: handoverFileName(overview.data.name, HANDOVER_EXTENSION),
        filters: [{ name: "l8editor-Übergabe", extensions: [HANDOVER_EXTENSION] }],
      });
      if (!path) return;
      const bytes = await packHandover({ path, usedOnly, note, onStep: setStep });
      if (bytes !== null) setSaved({ path, bytes });
    } catch (cause) {
      setError(errorMessage(cause, FAILED));
    } finally {
      setPending(false);
      setStep(null);
    }
  };

  const cancel = () => { cancelHandover().catch((cause: unknown) => setError(errorMessage(cause, FAILED))); };

  return {
    usedOnly, setUsedOnly, note, setNote, pending, step, saved, start, cancel,
    overview: overview.data, loading: overview.isFetching,
    error: error ?? (overview.error ? errorMessage(overview.error, FAILED) : null),
  };
}
