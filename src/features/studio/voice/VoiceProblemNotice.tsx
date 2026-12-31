import { StudioNotice } from "../chat/StudioNotice";
import { useVoice } from "./hooks/use-voice";
import { cancelVoice, recogniseAgain, startVoice } from "./lib/voice-session";

export function VoiceProblemNotice() {
  const problem = useVoice((voice) => voice.problem);
  if (!problem) return null;
  const kept = problem.retry === "recognise";
  return <StudioNotice message={problem.message} action={kept ? "Noch einmal versuchen" : "Noch einmal sprechen"} onAction={kept ? () => recogniseAgain() : () => void startVoice()}
    other={kept ? "Verwerfen" : "Schließen"} onOther={() => cancelVoice()} />;
}
