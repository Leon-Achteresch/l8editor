import { useEffect, useEffectEvent } from "react";
import { useEditorVisible } from "@/editor/hooks/use-editor-visible";
import { draftKey } from "../../lib/studio-state";
import { useStudioStore } from "../../lib/studio-store";
import { leaveVoice } from "../lib/voice-session";
import { useVoiceStore } from "../lib/voice-store";
import type { VoiceComposerOptions } from "../types/voice-props";
import { useVoiceShortcut } from "./use-voice-shortcut";

export function useVoiceComposer({ input, onSend }: VoiceComposerOptions) {
  const visible = useEditorVisible();
  const key = useStudioStore(draftKey);
  const active = useVoiceStore((state) => state.phase !== "idle" && state.draft === key);
  const sendWanted = useVoiceStore((state) => state.sendWanted);
  useVoiceShortcut(visible);
  useEffect(() => visible ? leaveVoice : undefined, [visible, key]);
  const send = useEffectEvent(onSend);
  useEffect(() => {
    if (!sendWanted) return;
    useVoiceStore.setState({ sendWanted: false });
    send();
  }, [sendWanted]);
  useEffect(() => {
    if (!active) return;
    return () => {
      const field = input.current;
      field?.focus({ preventScroll: true });
      field?.setSelectionRange(field.value.length, field.value.length);
    };
  }, [active, input]);
  return active;
}
