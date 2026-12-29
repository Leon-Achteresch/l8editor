import type { PreviewProgress } from "../types/preview";

const LONG_WAIT_MS = 15_000;

export function preparationText({ share, waitMs }: PreviewProgress): string {
  const percent = `Vorrendern · ${Math.floor(share * 100)} %`;
  if (waitMs === null || waitMs < 1_000) return percent;
  const seconds = Math.ceil(waitMs / 1_000);
  const start = `${percent} · Start in ${seconds < 90 ? `${seconds} s` : `${Math.ceil(seconds / 60)} min`}`;
  return waitMs < LONG_WAIT_MS ? start : `${start} · schneller mit kleinerer Auflösung`;
}
