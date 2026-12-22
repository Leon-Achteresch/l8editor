const percentile = (sorted, fraction) => sorted[Math.max(0, Math.ceil(sorted.length * fraction) - 1)] ?? 0;
const round = (value) => Math.round(value * 100) / 100;
const TIMER_TOLERANCE_MS = 1;
const STARTUP_MS = 500;

const gaps = (times) => times.slice(1).map((time, index) => time - times[index]).sort((left, right) => left - right);

function presentedInOrder(draws) {
  const span = Math.max(...draws.map(([, frame]) => frame)) + 1;
  let turns = 0;
  return draws.map(([time, frame], index) => {
    if (index > 0 && frame < draws[index - 1][1]) turns++;
    return [time, frame + turns * span];
  });
}

export function summarizePacing({ draws, ticks }, fps) {
  const settled = draws.filter(([time]) => time - (draws[0]?.[0] ?? 0) >= STARTUP_MS);
  const startupGapMax = round(gaps(draws.slice(0, draws.length - settled.length + 1).map(([time]) => time)).at(-1) ?? 0);
  return { startupGapMax, ...summarizeSettled(settled, ticks, fps) };
}

function summarizeSettled(draws, ticks, fps) {
  const intervals = gaps(draws.map(([time]) => time));
  const refresh = percentile(gaps(ticks), 0.5);
  const elapsed = draws.length > 1 ? draws.at(-1)[0] - draws[0][0] : 0;
  const summary = { draws: draws.length, drawnFps: round((draws.length - 1) * 1000 / elapsed), refreshMs: round(refresh),
    gapP50: round(percentile(intervals, 0.5)), gapP95: round(percentile(intervals, 0.95)), gapP99: round(percentile(intervals, 0.99)), gapMax: round(intervals.at(-1) ?? 0) };
  if (draws.length < 2 || draws.some(([, frame]) => frame < 0)) return { ...summary, onTime: null };
  const ordered = presentedInOrder(draws);
  const period = 1000 / fps;
  const origin = Math.min(...ordered.map(([time, frame]) => time - frame * period));
  const allowed = refresh + TIMER_TOLERANCE_MS;
  const punctual = new Set(ordered.filter(([time, frame]) => time - frame * period - origin <= allowed).map(([, frame]) => frame));
  const expected = ordered.at(-1)[1] - ordered[0][1] + 1;
  return { ...summary, expected, shown: new Set(ordered.map(([, frame]) => frame)).size, onTime: round(punctual.size * 100 / expected) };
}

export function summarizeGaps(times) {
  const intervals = gaps(times);
  return { count: times.length, p50: round(percentile(intervals, 0.5)), p95: round(percentile(intervals, 0.95)), p99: round(percentile(intervals, 0.99)), max: round(intervals.at(-1) ?? 0) };
}
