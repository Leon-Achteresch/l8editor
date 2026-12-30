import { useEffect, useEffectEvent } from "react";
import { useEditorVisible } from "@/editor/hooks/use-editor-visible";
import { focusIsLost } from "../../chat/lib/focus-is-lost";
import { draftKey } from "../../lib/studio-state";
import { useStudioChat, useStudioPane } from "../../chat/hooks/use-studio-chat";
import { leaveVoice } from "../lib/voice-session";
import { SILENT_VOICE, useVoiceStore } from "../lib/voice-store";
import type { VoiceComposerOptions } from "../types/voice-props";
import { useVoice } from "./use-voice";
import { useVoiceShortcut } from "./use-voice-shortcut";

export function useVoiceComposer({ input, onSend }: VoiceComposerOptions) {
  const pane = useStudioPane();
  const visible = useEditorVisible();
  const chat = useStudioChat(draftKey);
  const active = useVoice(({ phase }) => phase !== "idle");
  const sendWanted = useVoice((voice) => voice.sendWanted);
  const listens = visible && pane === "active";
  useVoiceShortcut(listens);
  useEffect(() => listens ? () => leaveVoice(chat) : undefined, [listens, chat]);
  const send = useEffectEvent(() => {
    useVoiceStore.setState({ [chat]: SILENT_VOICE });
    onSend();
  });
  useEffect(() => { if (sendWanted && pane === "active") send(); }, [sendWanted, pane]);
  useEffect(() => {
    if (!active) return;
    return () => {
      const field = input.current;
      if (!field || (!focusIsLost() && document.activeElement !== field)) return;
      field.focus({ preventScroll: true });
      field.setSelectionRange(field.value.length, field.value.length);
    };
  }, [active, input]);
  return active ? chat : null;
}
