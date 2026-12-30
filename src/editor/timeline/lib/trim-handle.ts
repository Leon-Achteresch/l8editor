import { timelinePercent } from "./timeline-scale";

const HANDLE = "var(--trim-handle-size)";
const INSIDE_SHARE = 4;

export function innerTrimHandleStyle(edge: "in" | "out", start: number, end: number, duration: number) {
  const width = `min(${HANDLE}, ${timelinePercent(Math.max(0, end - start), duration) / INSIDE_SHARE}%)`;
  return edge === "in" ? { left: `${timelinePercent(start, duration)}%`, width } : { left: `calc(${timelinePercent(end, duration)}% - ${width})`, width };
}

export function trimHandleStyle(edge: "in" | "out", start: number, end: number, duration: number) {
  const inside = `min(var(--trim-handle-inside), ${timelinePercent(Math.max(0, end - start), duration) / INSIDE_SHARE}%)`;
  if (edge === "in") {
    const at = `${timelinePercent(start, duration)}%`;
    return { left: `clamp(0px, calc(${at} - ${HANDLE}), calc(100% - 2 * ${HANDLE}))`, right: `clamp(${HANDLE}, calc(100% - ${at} - ${inside}), calc(100% - ${HANDLE}))` };
  }
  const at = `${timelinePercent(end, duration)}%`;
  return { left: `clamp(${HANDLE}, calc(${at} - ${inside}), calc(100% - ${HANDLE}))`, right: `clamp(0px, calc(100% - ${at} - ${HANDLE}), calc(100% - 2 * ${HANDLE}))` };
}
