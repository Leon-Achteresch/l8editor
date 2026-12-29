export const RESOLUTION_OPTIONS = [
  { value: "full", label: "Original · volle Auflösung" },
  { value: "half", label: "½ · halbe Auflösung" },
  { value: "quarter", label: "¼ · Vorschau" },
] as const;

export const QUALITY_OPTIONS = [
  { value: "best", label: "Beste Qualität" },
  { value: "draft", label: "Entwurf · schneller" },
] as const;

export const PRORES_OPTIONS = [
  { value: "proxy", label: "Proxy" },
  { value: "lt", label: "LT" },
  { value: "standard", label: "422" },
  { value: "hq", label: "422 HQ" },
] as const;

export const AUDIO_OPTIONS = [
  { value: "auto", label: "Wenn vorhanden" },
  { value: "on", label: "Immer einschließen" },
  { value: "off", label: "Ohne Audio" },
] as const;

export const SAMPLE_RATE_OPTIONS = [
  { value: "48000", label: "48 kHz" },
  { value: "44100", label: "44,1 kHz" },
  { value: "96000", label: "96 kHz" },
] as const;

export const CHANNEL_OPTIONS = [
  { value: "stereo", label: "Stereo" },
  { value: "mono", label: "Mono" },
] as const;
