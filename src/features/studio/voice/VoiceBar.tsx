import { useEffect, useRef } from "react";
import type { KeyboardEvent } from "react";
import { X } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { Spinner } from "@/components/ui/spinner";
import { focusIsLost } from "../chat/lib/focus-is-lost";
import { StudioSpeechModel } from "../chat/StudioSpeechModel";
import { useStudioChat } from "../chat/hooks/use-studio-chat";
import { useVoice } from "./hooks/use-voice";
import { cancelVoice, finishVoice, recogniseAgain } from "./lib/voice-session";
import type { VoiceBarProps } from "./types/voice-props";
import { VoiceListening } from "./VoiceListening";
import "@/editor/recording/recording.css";
import "./voice.css";

const WAITING = { asking: "Mikrofon wird geöffnet …", recognising: "Sprache wird erkannt …" };

export function VoiceBar({ chat }: VoiceBarProps) {
  const bar = useRef<HTMLDivElement>(null);
  const phase = useVoice((voice) => voice.phase);
  const stream = useVoice((voice) => voice.stream);
  const written = useStudioChat((state) => state.draft.text.trim());
  const starts = phase === "asking";
  useEffect(() => { if (starts || focusIsLost()) bar.current?.focus({ preventScroll: true }); }, [starts]);
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); cancelVoice(); }
    if (event.key === "Enter" && event.target === event.currentTarget) { event.preventDefault(); finishVoice("send"); }
  };
  return <div ref={bar} className="voice" role="group" aria-label="Spracheingabe" aria-description="Enter sendet, Escape verwirft" tabIndex={-1} onKeyDown={onKeyDown}>
    {written && <p className="voice-written">{written}</p>}
    {phase === "model" && <StudioSpeechModel thread={`voice:${chat}`} onReady={() => recogniseAgain(chat)} />}
    <div className="voice-bar" data-phase={phase}>
      <IconButton icon={<X size={15} />} title="Aufnahme verwerfen" tooltip="Escape" tooltipSide="top" size="icon-sm" onClick={() => cancelVoice()} />
      {phase === "listening" && stream && <VoiceListening stream={stream} />}
      {(phase === "asking" || phase === "recognising") && <p role="status"><Spinner aria-hidden="true" />{WAITING[phase]}</p>}
      {phase === "model" && <p>Deine Aufnahme bleibt so lange hier.</p>}
    </div>
  </div>;
}
