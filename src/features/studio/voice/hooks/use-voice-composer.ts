import { useEffect, useEffectEvent } from "react";
import { useEditorVisible } from "@/editor/hooks/use-editor-visible";
import { draftKey } from "../../lib/studio-state";
import { useStudioChat, useStudioPane } from "../../chat/hooks/use-studio-chat";
import { leaveVoice } from "../lib/voice-session";
import { useVoiceStore } from "../lib/voice-store";
import type { VoiceComposerOptions } from "../types/voice-props";
import { useVoiceShortcut } from "./use-voice-shortcut";

export function useVoiceComposer({ input, onSend }: VoiceComposerOptions) {
  const pane = useStudioPane();
  const visible = useEditorVisible();
  const key = useStudioChat(draftKey);
  const active = useVoiceStore((state) => state.phase !== "idle" && state.draft === key);
  const sendWanted = useVoiceStore((state) => state.sendWanted);
  useVoiceShortcut(visible && pane === "active");
  useEffect(() => visible ? leaveVoice : undefined, [visible, key]);
  const send = useEffectEvent(onSend);
  useEffect(() => {
    if (!sendWanted || pane === "beside") return;
    useVoiceStore.setState({ sendWanted: false });
    send();
  }, [sendWanted, pane]);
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
