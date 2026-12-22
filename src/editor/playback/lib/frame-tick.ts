const VSYNC_JITTER_MS = 2;
const EARLY_JITTER_MS = 5;
const LATE_JITTER_MS = 3;
const ROUNDING = 1e-6;

export function dueTick(elapsedMs: number, shown: number, periodMs: number, shownEarly = false): number {
  const due = Math.max(0, shown, Math.floor(elapsedMs / periodMs + ROUNDING));
  const tolerance = shownEarly ? EARLY_JITTER_MS : VSYNC_JITTER_MS;
  if (due === shown && (shown + 1) * periodMs - elapsedMs <= tolerance) return shown + 1;
  if (due === shown + 2 && elapsedMs - due * periodMs <= LATE_JITTER_MS) return shown + 1;
  return due;
}
