import { useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { useQuery } from "@tanstack/react-query";
import { errorMessage } from "@/lib/error-message";
import { acceptHandover, cancelHandover, describeHandover } from "../lib/handover-api";
import type { AcceptHandoverDialogProps, HandoverStep } from "../types/handover";

const FAILED = "Die Übergabe konnte nicht angenommen werden.";

export function useAcceptHandover({ path, execute, onClose }: AcceptHandoverDialogProps) {
  const [pending, setPending] = useState(false);
  const [step, setStep] = useState<HandoverStep | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [project, setProject] = useState<string | null>(null);
  const details = useQuery({
    queryKey: ["handover-package", path], queryFn: () => describeHandover(path),
    networkMode: "always", retry: false, staleTime: 0, gcTime: 0, refetchOnWindowFocus: false,
  });

  const run = async (work: () => Promise<void>) => {
    if (pending) return;
    setPending(true);
    setError(null);
    try { await work(); }
    catch (cause) { setError(errorMessage(cause, FAILED)); }
    finally { setPending(false); setStep(null); }
  };

  const openProject = async (accepted: string) => {
    if (await execute("file.open", { path: accepted })) onClose();
  };

  const accept = () => run(async () => {
    const folder = await open({ title: "Zielordner wählen", directory: true, multiple: false });
    if (!folder) return;
    const accepted = await acceptHandover({ path, folder, onStep: setStep });
    if (!accepted) return;
    setProject(accepted);
    await openProject(accepted);
  });

  const cancel = () => { cancelHandover().catch((cause: unknown) => setError(errorMessage(cause, FAILED))); };

  return {
    details: details.data, pending, step, project, accept, cancel,
    openAgain: () => run(async () => { if (project) await openProject(project); }),
    error: error ?? (details.error ? errorMessage(details.error, FAILED) : null),
  };
}
