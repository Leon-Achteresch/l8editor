import { Mic } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { formatCommandShortcut } from "@/features/shell/lib/command-shortcut";
import { useVoice } from "./hooks/use-voice";
import { startVoice } from "./lib/voice-session";
import { VOICE_ARIA_KEYS, VOICE_SHORTCUT } from "./lib/voice-shortcut";

export function VoiceButton() {
  const idle = useVoice(({ phase }) => phase === "idle");
  return <IconButton icon={<Mic size={15} />} title="Nachricht sprechen" tooltip={`${formatCommandShortcut(VOICE_SHORTCUT)} · gedrückt halten, loslassen sendet`} tooltipSide="top" size="icon-sm"
    aria-keyshortcuts={VOICE_ARIA_KEYS} disabled={!idle} onClick={() => void startVoice()} />;
}
