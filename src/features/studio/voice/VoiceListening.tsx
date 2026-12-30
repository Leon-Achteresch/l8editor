import { ArrowUp } from "lucide-react";
import { RecorderMeter } from "@/editor/recording/RecorderMeter";
import { useElapsed } from "@/editor/recording/hooks/use-elapsed";
import { Button } from "@/components/ui/button";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { StudioHint } from "../chat/StudioHint";
import { finishVoice } from "./lib/voice-session";
import { useVoiceStore } from "./lib/voice-store";
import type { VoiceStreamProps } from "./types/voice-props";
import { VoiceWave } from "./VoiceWave";

export function VoiceListening({ stream }: VoiceStreamProps) {
  const reduced = useReducedMotion();
  const startedAt = useVoiceStore((state) => state.startedAt);
  const elapsed = useElapsed(startedAt, true);
  return <>
    {reduced ? <RecorderMeter stream={stream} /> : <VoiceWave stream={stream} />}
    <span className="sr-only" role="status">Aufnahme läuft</span>
    <time role="timer" aria-label="Aufnahmezeit">{elapsed}</time>
    <StudioHint text="Text erst ansehen und ändern"><Button variant="ghost" size="sm" onClick={() => finishVoice("text")}>Text</Button></StudioHint>
    <StudioHint text="Enter"><Button size="sm" onClick={() => finishVoice("send")}><ArrowUp aria-hidden="true" />Senden</Button></StudioHint>
  </>;
}
