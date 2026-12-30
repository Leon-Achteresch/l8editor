const GOLDEN_ANGLE = 2.399963229728653;
const PLASTIC_X = 0.7548776662466927;
const PLASTIC_Y = 0.5698402909980532;
const MIN_STILL_SHARE = 0.65;
const MIN_SAMPLES = 8;
const SAMPLES_PER_BLUR_PIXEL = 1.1;

export interface SubFrame {
  time: number;
  pixel: [number, number];
  lens: [number, number];
  key: [number, number];
  sky: [number, number];
  seed: number;
}

function shuffled(count: number, seed: number): number[] {
  const order = Array.from({ length: count }, (_, index) => index);
  let state = seed;
  for (let index = count - 1; index > 0; index--) {
    state = (Math.imul(state, 1103515245) + 12345) & 0x7fffffff;
    const other = state % (index + 1);
    [order[index], order[other]] = [order[other], order[index]];
  }
  return order;
}

function onDisc(index: number, count: number): [number, number] {
  const radius = Math.sqrt((index + 0.5) / count);
  const angle = index * GOLDEN_ANGLE;
  return [radius * Math.cos(angle), radius * Math.sin(angle)];
}

export function subFrames(count: number): SubFrame[] {
  const lens = shuffled(count, 11);
  const key = shuffled(count, 47);
  const sky = shuffled(count, 101);
  return Array.from({ length: count }, (_, index) => ({
    time: (index + 0.5) / count,
    pixel: [((index + 1) * PLASTIC_X) % 1 - 0.5, ((index + 1) * PLASTIC_Y) % 1 - 0.5],
    lens: onDisc(lens[index], count),
    key: onDisc(key[index], count),
    sky: onDisc(sky[index], count),
    seed: index,
  }));
}

export function sampleCount(budget: number, blurPixels: number): number {
  const most = Math.max(1, Math.round(budget));
  const still = Math.min(most, Math.max(MIN_SAMPLES, Math.round(most * MIN_STILL_SHARE)));
  return Math.min(most, Math.max(still, Math.ceil(blurPixels * SAMPLES_PER_BLUR_PIXEL)));
}
