import { useEffect, useRef, useState } from "react";
import { errorMessage } from "@/lib/error-message";
import { assistParams, KEYFRAME_ASSIST, readAssistPreview } from "../lib/keyframe-assist";
import type { AssistPreview, KeyframeAssistDialogProps } from "../types/keyframe-assist";

const DEFAULTS = { smooth: ["1", ""], wiggle: ["5", "10"] } as const;

export function useKeyframeAssist({ mode, selectedKeyCount, execute, onOpenChange }: KeyframeAssistDialogProps) {
  const config = KEYFRAME_ASSIST[mode];
  const [first, setFirst] = useState<string>(DEFAULTS[mode][0]);
  const [second, setSecond] = useState<string>(DEFAULTS[mode][1]);
  const [preview, setPreview] = useState<AssistPreview | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const enough = selectedKeyCount >= config.minKeys;
  const params = assistParams(mode, first, second);
  const change = (set: (value: string) => void) => (value: string) => {
    set(value);
    setPreview(null);
    setError(null);
  };

  const run = async (work: (values: Record<string, unknown>) => Promise<void>) => {
    if (!params || !enough || pending) return;
    setPending(true);
    setError(null);
    try {
      await work(params);
    } catch (cause) {
      if (mounted.current) setError(errorMessage(cause, "Vorschau nicht möglich."));
    } finally {
      if (mounted.current) setPending(false);
    }
  };

  const check = () => run(async (values) => {
    const result = await readAssistPreview(mode, values);
    if (mounted.current) setPreview(result);
  });

  const apply = () => run(async (values) => {
    if (!preview) return;
    const ok = await execute(config.command, values);
    if (!mounted.current) return;
    if (!ok) throw new Error("Keyframes konnten nicht geändert werden.");
    onOpenChange(false);
  });

  return {
    config, first, second, preview, pending, error, enough, valid: params !== null,
    changeFirst: change(setFirst), changeSecond: change(setSecond), check, apply,
  };
}
