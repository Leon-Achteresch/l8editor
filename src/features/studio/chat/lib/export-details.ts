import type { StudioExport } from "../types/studio-turn-model";
import { formatDuration } from "./format-duration";

const MEGABYTE = 1_000_000;

export function exportDetails({ width, height, seconds, bytes }: StudioExport) {
  const size = bytes === null ? null : `${(bytes / MEGABYTE).toLocaleString("de-DE", { maximumFractionDigits: bytes < 10 * MEGABYTE ? 1 : 0 })} MB`;
  return [width && height && `${width} × ${height}`, seconds !== null && formatDuration(seconds * 1_000), size].filter(Boolean).join(" · ");
}
