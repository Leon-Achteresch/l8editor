import { useEffect, useRef, useState } from "react";
import { errorMessage } from "@/lib/error-message";
import { editorErrorMessage } from "../../lib/editor-error-message";

export function useToolAction() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mounted = useRef(true);
  const running = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const run = async (work: (active: () => boolean) => Promise<void>, fallback: string) => {
    if (running.current) return;
    running.current = true;
    setPending(true);
    setError(null);
    try { await work(() => mounted.current); }
    catch (cause) { if (mounted.current) setError(editorErrorMessage(errorMessage(cause, fallback), fallback).summary); }
    finally {
      running.current = false;
      if (mounted.current) setPending(false);
    }
  };
  return { pending, error, setError, run };
}
