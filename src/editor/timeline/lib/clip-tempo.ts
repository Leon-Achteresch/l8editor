const FULL_SPEED = 100;
const MIN_TEMPO = 1;
const MAX_TEMPO = 10000;
const ROUNDING = 100;

export const SOURCE_LAYER_TYPES = new Set(["Footage", "Composition"]);

export function clipTempo(stretch: number) {
  return Math.round(ROUNDING * FULL_SPEED * FULL_SPEED / Math.abs(stretch)) / ROUNDING;
}

export function stretchForTempo(tempo: number, stretch: number) {
  return Math.sign(stretch || 1) * FULL_SPEED * FULL_SPEED / tempo;
}

export function tempoError(tempo: number) {
  if (!Number.isFinite(tempo) || tempo <= 0) return "Tempo über 0 % wählen.";
  if (tempo < MIN_TEMPO || tempo > MAX_TEMPO) return `Tempo zwischen ${MIN_TEMPO} und ${MAX_TEMPO} % wählen.`;
  return null;
}

export function tempoDuration(span: number, stretch: number, tempo: number) {
  return span * Math.abs(stretchForTempo(tempo, stretch)) / Math.abs(stretch || FULL_SPEED);
}
