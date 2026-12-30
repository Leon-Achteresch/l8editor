import { StudioNotice } from "../chat/StudioNotice";
import { draftKey } from "../lib/studio-state";
import { useStudioChat } from "../chat/hooks/use-studio-chat";
import { cancelVoice, recogniseAgain, startVoice } from "./lib/voice-session";
import { useVoiceStore } from "./lib/voice-store";

export function VoiceProblemNotice() {
  const key = useStudioChat(draftKey);
  const problem = useVoiceStore((state) => state.draft === key ? state.problem : null);
  if (!problem) return null;
  const kept = problem.retry === "recognise";
  return <StudioNotice message={problem.message} action={kept ? "Noch einmal versuchen" : "Noch einmal sprechen"} onAction={kept ? recogniseAgain : () => void startVoice()}
    other={kept ? "Verwerfen" : "Schließen"} onOther={cancelVoice} />;
}
