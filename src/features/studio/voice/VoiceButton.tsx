import { Mic } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { formatCommandShortcut } from "@/features/shell/lib/command-shortcut";
import { startVoice } from "./lib/voice-session";
import { VOICE_ARIA_KEYS, VOICE_SHORTCUT } from "./lib/voice-shortcut";
import { useVoiceStore } from "./lib/voice-store";

export function VoiceButton() {
  const free = useVoiceStore((state) => state.phase === "idle" || state.phase === "model");
  return <IconButton icon={<Mic size={15} />} title="Nachricht sprechen" tooltip={`${formatCommandShortcut(VOICE_SHORTCUT)} · gedrückt halten, loslassen sendet`} tooltipSide="top" size="icon-sm"
    aria-keyshortcuts={VOICE_ARIA_KEYS} disabled={!free} onClick={() => void startVoice()} />;
}
