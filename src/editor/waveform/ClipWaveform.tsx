import { WaveformCanvas } from "./WaveformCanvas";
import { hasWaveform } from "./lib/waveform-peaks";
import type { ClipWaveformProps } from "./types/waveform";

export function ClipWaveform(props: ClipWaveformProps) {
  return hasWaveform(props.clip) ? <WaveformCanvas {...props} /> : null;
}
