import { useEffect, useEffectEvent } from "react";
import { useEditorVisible } from "@/editor/hooks/use-editor-visible";
import { focusIsLost } from "../../chat/lib/focus-is-lost";
import { draftKey } from "../../lib/studio-state";
import { useStudioStore } from "../../lib/studio-store";
import { leaveVoice } from "../lib/voice-session";
import { SILENT_VOICE, useVoiceStore } from "../lib/voice-store";
import type { VoiceComposerOptions } from "../types/voice-props";
import { useVoice } from "./use-voice";
import { useVoiceShortcut } from "./use-voice-shortcut";

export function useVoiceComposer({ input, onSend }: VoiceComposerOptions) {
  const visible = useEditorVisible();
  const chat = useStudioStore(draftKey);
  const active = useVoice(({ phase }) => phase !== "idle");
  const sendWanted = useVoice((voice) => voice.sendWanted);
  useVoiceShortcut(visible);
  useEffect(() => visible ? () => leaveVoice(chat) : undefined, [visible, chat]);
  const send = useEffectEvent(() => {
    useVoiceStore.setState({ [chat]: SILENT_VOICE });
    onSend();
  });
  useEffect(() => { if (sendWanted) send(); }, [sendWanted]);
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
