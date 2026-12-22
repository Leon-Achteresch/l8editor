export interface FakeAudioOptions {
  sampleRate?: number;
  ppm?: number;
  latencyMs?: number;
  burstMs?: number;
  jitterMs?: number;
  timestamps?: boolean;
  wake?: "now" | "never" | number;
}

export interface FakeSource {
  buffer: AudioBuffer | null;
  start: number;
  offset: number;
  stop: number;
}

export interface HeardPiece {
  from: number;
  to: number;
  media: number;
}
