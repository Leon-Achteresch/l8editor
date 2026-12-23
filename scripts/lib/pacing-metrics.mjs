const percentile = (sorted, fraction) => sorted[Math.max(0, Math.ceil(sorted.length * fraction) - 1)] ?? 0;
const round = (value) => Math.round(value * 100) / 100;
const TIMER_TOLERANCE_MS = 1;
const SHOWN_EARLY_MS = 5;
const STARTUP_MS = 500;
const WINDOW_MS = 1000;
const HANG_MS = 250;
const RATE_TOLERANCE = 1.01;
const QUAD_TOLERANCE_PX = 0.01;

const gaps = (times) => times.slice(1).map((time, index) => time - times[index]).sort((left, right) => left - right);
const medianGap = (times) => percentile(gaps(times), 0.5);
const display = (value) => value.toLocaleString("de-DE", { maximumFractionDigits: 2 });

function presentedInOrder(draws, frames) {
  const span = frames ?? Math.max(...draws.map(([, frame]) => frame)) + 1;
  let turns = 0;
  return draws.map(([time, frame], index) => {
    if (index > 0 && frame < draws[index - 1][1]) turns++;
    return [time, frame + turns * span];
  });
}

function slowestSecond(times, until) {
  const windows = times.length > 0 ? Math.floor((until - times[0]) / WINDOW_MS) : 0;
  if (windows < 1) return null;
  return Math.min(...Array.from({ length: windows }, (_, index) => {
    const from = times[0] + index * WINDOW_MS;
    return times.filter((time) => time >= from && time < from + WINDOW_MS).length;
  }));
}

function idleGap(ticks, pressed, fraction) {
  const idle = ticks.filter((time) => time < pressed);
  return percentile(gaps(idle.length > 1 ? idle : ticks), fraction);
}

export function summarizePacing({ draws, ticks, pressed, until, frames }, fps) {
  const first = draws[0]?.[0] ?? 0;
  const settled = draws.filter(([time]) => time - first >= STARTUP_MS);
  const startupGapMax = round(gaps(draws.slice(0, draws.length - settled.length + 1).map(([time]) => time)).at(-1) ?? 0);
  const refresh = idleGap(ticks, pressed, 0.5);
  return { startupGapMax, refreshMs: round(refresh), playingRefreshMs: round(medianGap(ticks.filter((time) => time >= first))),
    ...summarizeSettled(settled, { refresh, frames, until: until ?? draws.at(-1)?.[0] ?? 0 }, fps) };
}

function summarizeSettled(draws, { refresh, frames, until }, fps) {
  const times = draws.map(([time]) => time);
  const intervals = gaps(times);
  const silence = times.length > 0 ? Math.max(0, until - times.at(-1)) : 0;
  const elapsed = times.length > 1 ? times.at(-1) - times[0] : 0;
  const summary = { draws: draws.length, drawnFps: elapsed > 0 ? round((draws.length - 1) * 1000 / elapsed) : 0, slowestSecond: slowestSecond(times, until),
    gapP50: round(percentile(intervals, 0.5)), gapP95: round(percentile(intervals, 0.95)), gapP99: round(percentile(intervals, 0.99)),
    gapMax: round(Math.max(intervals.at(-1) ?? 0, silence)), hangs: [...intervals, silence].filter((gap) => gap > HANG_MS).length };
  if (draws.length < 2 || draws.some(([, frame]) => frame < 0)) return { ...summary, onTime: null };
  const ordered = presentedInOrder(draws, frames);
  const period = 1000 / fps;
  const origin = Math.min(...ordered.map(([time, frame]) => time - frame * period));
  const allowed = refresh + SHOWN_EARLY_MS + TIMER_TOLERANCE_MS;
  const punctual = new Set(ordered.filter(([time, frame]) => time - frame * period - origin <= allowed).map(([, frame]) => frame));
  const neverShown = Math.max(0, Math.floor((silence - allowed) / period));
  const expected = ordered.at(-1)[1] - ordered[0][1] + 1 + neverShown;
  const shown = new Set(ordered.map(([, frame]) => frame)).size;
  return { ...summary, expected, shown, skipped: expected - shown, onTime: round(punctual.size * 100 / expected) };
}

export function summarizeGaps(times) {
  const intervals = gaps(times);
  return { count: times.length, p50: round(percentile(intervals, 0.5)), p95: round(percentile(intervals, 0.95)), p99: round(percentile(intervals, 0.99)), max: round(intervals.at(-1) ?? 0) };
}

export function summarizeDrag({ draws, ticks, pressed, until }) {
  const images = draws.map(([time]) => time).filter((time) => time >= pressed);
  return { images: { ...summarizeGaps([...images, until]), count: images.length },
    firstImageMs: images.length > 0 ? round(images[0] - pressed) : null, refreshMs: round(idleGap(ticks, pressed, 0.5)), idleP95Ms: round(idleGap(ticks, pressed, 0.95)) };
}

export function quadDistance(left, right) {
  if (left?.length !== 4 || right?.length !== 4) return null;
  return Math.max(...left.map(([x, y], index) => Math.hypot(x - right[index][0], y - right[index][1])));
}

function verdict(violations, { refreshMs, fps }, changes, limit) {
  const worse = changes.filter((change) => change.worse)
    .map(({ label, unit, before, now }) => `${label} schlechter als vorher: ${display(before)} → ${display(now)}${unit}`);
  const reasons = [...violations.filter(Boolean), ...worse];
  const limits = [limit, belowProjectRate(refreshMs, fps)
    && `Bildschirm schafft nur ${display(1000 / refreshMs)} Hz, das Projekt braucht ${display(fps)} FPS`].filter(Boolean);
  return { status: reasons.length > 0 ? "failed" : limits.length > 0 ? "limited" : "passed", reasons: [...reasons, ...limits] };
}

const belowProjectRate = (refreshMs, fps) => refreshMs * fps > 1000 * RATE_TOLERANCE;

export function judgePacing(result, budget, changes = []) {
  if (result.error) return { status: "failed", reasons: [result.error] };
  const { onTime, hangs, startupMs, phase, refreshMs, fps, pixels, hidden } = result;
  return verdict([
    hidden && "Fenster war während der Messung nicht sichtbar",
    !(refreshMs > 0) && "Bildschirmtakt nicht messbar",
    onTime === null && "zu wenige auswertbare Bilder",
    onTime !== null && onTime < budget.onTime && !belowProjectRate(refreshMs, fps) && `nur ${display(onTime)} % pünktlich, Budget ${display(budget.onTime)} %`,
    hangs > budget.hangs && `${hangs} Hänger über ${HANG_MS} ms, erlaubt ${budget.hangs}`,
    phase === "cached" && startupMs > budget.restartMs && `Start aus fertigem Cache nach ${display(startupMs)} ms, Budget ${display(budget.restartMs)} ms`,
    pixels?.error,
    pixels?.difference > budget.pixels && `Bild weicht um ${pixels.difference} von 255 von der Referenz ab`,
  ], result, changes);
}

export function judgeDrag(result, budget, changes = []) {
  if (result.error) return { status: "failed", reasons: [result.error] };
  const { images, refreshMs, idleP95Ms, timerMs, changed, endDistance, oneUndoStep } = result;
  const wanted = budget.p95 + timerMs;
  const allowed = Math.max(wanted, idleP95Ms + TIMER_TOLERANCE_MS + timerMs);
  return verdict([
    !(refreshMs > 0) && "Bildschirmtakt nicht messbar",
    images.count < 2 && "keine Bilder beim Ziehen",
    images.p95 > allowed && `P95 ${display(images.p95)} ms, Budget ${display(allowed)} ms`,
    !changed && "Ebene hat sich nicht verändert",
    changed && (endDistance === null || !(endDistance <= QUAD_TOLERANCE_PX)) && (endDistance === null ? "Endlage beim Ziehen nicht lesbar" : `Endlage weicht um ${display(endDistance)} px vom letzten Bild ab`),
    !oneUndoStep && "ein Undo-Schritt stellt den Anfang nicht wieder her",
  ], result, changes, images.p95 > wanted && images.p95 <= allowed && `P95 ${display(images.p95)} ms statt ${display(wanted)} ms, der Bildschirm selbst liegt in Ruhe bei ${display(idleP95Ms)} ms`);
}

const muchSlower = (now, before) => now > before * 1.5 && now - before > 250;
const oneFrameLater = (now, before) => now - before > 17;

export const PACING_COMPARISON = [
  { label: "pünktlich", unit: " %", read: (result) => result.onTime, worse: (now, before) => before - now > 1 },
  { label: "P95", unit: " ms", read: (result) => result.gapP95, worse: oneFrameLater },
  { label: "Start", unit: " ms", read: (result) => result.startupMs, worse: muchSlower },
  { label: "Cache", unit: " ms", read: (result) => result.preparedMs, worse: muchSlower },
];

export const DRAG_COMPARISON = [
  { label: "P95", unit: " ms", read: (result) => result.images?.p95, worse: oneFrameLater },
  { label: "erstes Bild", unit: " ms", read: (result) => result.firstImageMs, worse: muchSlower },
];

const caseKey = ({ project, fps, phase = "fresh", mode, canvas }) => [project, fps, phase, mode, canvas?.[0], canvas?.[1]].join("|");

export function compareWithEarlier(result, earlier, comparison) {
  const match = earlier.find((candidate) => caseKey(candidate) === caseKey(result));
  if (!match) return [];
  return comparison.flatMap(({ label, unit, read, worse }) => {
    const [now, before] = [read(result), read(match)];
    return Number.isFinite(now) && Number.isFinite(before) ? [{ label, unit, before, now, worse: worse(now, before) }] : [];
  });
}

export function exitCode(results) {
  if (results.length === 0 || results.some(({ status }) => status === "failed")) return 1;
  return results.some(({ status }) => status === "limited") ? 2 : 0;
}
