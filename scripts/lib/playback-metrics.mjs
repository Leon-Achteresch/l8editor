const percentile = (sorted, fraction) => sorted[Math.max(0, Math.ceil(sorted.length * fraction) - 1)] ?? 0;

export function summarizeDurations(samples, budgetMs, timerQuantumMs = 0) {
  const sorted = [...samples].sort((left, right) => left - right);
  return { count: samples.length, medianMs: percentile(sorted, 0.5), p95Ms: percentile(sorted, 0.95),
    p99Ms: percentile(sorted, 0.99), maxMs: sorted.at(-1) ?? 0,
    overBudget: samples.filter((value) => value > budgetMs + 1e-7).length,
    definiteOverBudget: samples.filter((value) => value > budgetMs + timerQuantumMs + 1e-7).length };
}

export function summarizePlayback({ fps, frameCount, elapsedMs, draws, ticks, unavailable, timerQuantumMs = 0 }) {
  const budgetMs = 1000 / fps;
  const intervals = draws.slice(1).map((draw, index) => draw.atMs - draws[index].atMs);
  let skippedFrames = 0;
  for (let index = 1; index < draws.length; index++) {
    const advance = (draws[index].frame - draws[index - 1].frame + frameCount) % frameCount;
    skippedFrames += Math.max(0, advance - 1);
  }
  const seconds = Array.from({ length: Math.floor(elapsedMs / 1000) }, (_, index) => ({
    second: index, submittedFrames: draws.filter((draw) => draw.atMs >= index * 1000 && draw.atMs < (index + 1) * 1000).length,
  }));
  const gaps = summarizeDurations(intervals, budgetMs, timerQuantumMs);
  const tickGaps = summarizeDurations(ticks.slice(1).map((tick, index) => tick.atMs - ticks[index].atMs), budgetMs, timerQuantumMs);
  return { targetFps: fps, frameBudgetMs: budgetMs, elapsedMs, submittedFrames: draws.length,
    timerQuantumMs, gapsOverOneAndAHalfFrames: intervals.filter((value) => value > budgetMs * 1.5).length,
    submittedFps: draws.length * 1000 / elapsedMs, skippedFrames,
    unavailableTicks: unavailable, repeatedTicks: ticks.filter((tick) => !tick.drew).length,
    gaps, tickGaps, drawWork: summarizeDurations(draws.map((draw) => draw.workMs), budgetMs, timerQuantumMs),
    tickWork: summarizeDurations(ticks.map((tick) => tick.workMs), budgetMs, timerQuantumMs),
    oneSecondWindows: seconds,
    minimumOneSecondFps: seconds.length ? Math.min(...seconds.map((second) => second.submittedFrames)) : null,
    strictBudgetPassed: draws.length > 1 && unavailable === 0 && skippedFrames === 0 && gaps.overBudget === 0
      && elapsedMs - draws.at(-1).atMs <= budgetMs + 1e-7,
  };
}
