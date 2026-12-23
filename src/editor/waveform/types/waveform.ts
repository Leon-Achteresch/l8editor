export interface WaveformClip {
  item?: number | null;
  soundSource?: number | null;
  audioOnly?: boolean;
  timeRemapped?: boolean;
  in: number;
  out: number;
  start: number;
  stretch: number;
}

export interface ClipWaveformProps {
  clip: WaveformClip;
  duration: number;
  paused: boolean;
}

export interface WaveformSlice {
  from: number;
  rate: number;
  duration: number;
  peaks: number[];
}

export interface WaveformPeaks {
  rate: number;
  peaks: number[];
}
