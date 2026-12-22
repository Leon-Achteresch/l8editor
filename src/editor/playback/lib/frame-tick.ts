const VSYNC_JITTER_MS = 3;
const ROUNDING = 1e-6;

export function dueTick(elapsedMs: number, shown: number, periodMs: number): number {
  const due = Math.max(0, Math.floor(elapsedMs / periodMs + ROUNDING));
  if (due === shown && (shown + 1) * periodMs - elapsedMs <= VSYNC_JITTER_MS) return shown + 1;
  if (due === shown + 2 && elapsedMs - due * periodMs <= VSYNC_JITTER_MS) return shown + 1;
  return due;
}
