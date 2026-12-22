import { useSyncExternalStore } from "react";
import type { CacheBarProps } from "./types/frame-cache";
import "./cache-bar.css";

export function CacheBar({ cache, duration, frameRate }: CacheBarProps) {
  const ranges = useSyncExternalStore(cache.subscribe, cache.get);
  const frames = Math.max(1, Math.round(duration * frameRate));
  return <div className="cache-bar" aria-hidden="true">
    {ranges.map(([first, last]) => <span key={first} style={{ left: `${first * 100 / frames}%`, width: `${(last - first + 1) * 100 / frames}%` }} />)}
  </div>;
}
