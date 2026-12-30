import { useVoiceWave } from "./hooks/use-voice-wave";
import type { VoiceStreamProps } from "./types/voice-props";

const BARS = Array.from({ length: 160 }, (_, index) => index);

export function VoiceWave({ stream }: VoiceStreamProps) {
  const wave = useVoiceWave(stream);
  return <div ref={wave} className="voice-wave" aria-hidden="true">{BARS.map((bar) => <i key={bar} />)}</div>;
}
