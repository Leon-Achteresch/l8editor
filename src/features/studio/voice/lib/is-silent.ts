const WINDOW_SECONDS = 0.03;
const SPOKEN_WINDOWS = 5;
const FLOOR_SHARE = 0.8;
const QUIETEST_SPEECH_DB = -55;
const CLEARLY_LOUD_DB = -30;
const ABOVE_NOISE_DB = 9;
const SMALLEST_POWER = 1e-12;

function windowLevels(samples: Float32Array, size: number) {
  return Array.from({ length: Math.floor(samples.length / size) }, (_, index) => {
    const power = samples.subarray(index * size, (index + 1) * size).reduce((sum, sample) => sum + sample * sample, 0) / size;
    return 10 * Math.log10(Math.max(power, SMALLEST_POWER));
  });
}

export function isSilent(samples: Float32Array, rate: number): boolean {
  const levels = windowLevels(samples, Math.round(rate * WINDOW_SECONDS)).sort((a, b) => b - a);
  if (levels.length <= SPOKEN_WINDOWS) return true;
  const loud = levels[SPOKEN_WINDOWS - 1];
  const floor = levels[Math.floor((levels.length - 1) * FLOOR_SHARE)];
  return loud < QUIETEST_SPEECH_DB || (loud < CLEARLY_LOUD_DB && loud - floor < ABOVE_NOISE_DB);
}
