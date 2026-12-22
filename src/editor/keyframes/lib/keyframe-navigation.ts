import { keyCompTime } from "../../inspector/lib/properties";
import type { PropertyContext, PropertyKey } from "../../inspector/types/properties";
import type { KeyframeEntry } from "../types/keyframes";

export const KEYFRAME_MARKER_LIMIT = 256;
export const KEYFRAME_PAGE_SIZE = 100;
const OVERVIEW_SEGMENTS = 1000;

export function orderedKeyframes(keys: PropertyKey[], context: Pick<PropertyContext,"start"|"stretch">): KeyframeEntry[] {
  return keys.map(key=>({key,time:keyCompTime(key.time,context)})).sort((a,b)=>a.time-b.time);
}

export function nearestKeyframe(entries: KeyframeEntry[], time: number) {
  if (!entries.length) return -1;
  let low=0,high=entries.length-1;
  while(low<high){const middle=Math.floor((low+high)/2);if((entries[middle]?.time??Infinity)<time)low=middle+1;else high=middle;}
  const previous=entries[low-1],next=entries[low];
  return previous && next && Math.abs(previous.time-time)<=Math.abs(next.time-time)?low-1:low;
}

export function keyframeDensityPath(entries: KeyframeEntry[], duration: number) {
  if (!(duration>0)) return "";
  const positions=new Set(entries.map(entry=>Math.round(OVERVIEW_SEGMENTS*Math.max(0,Math.min(1,entry.time/duration)))));
  return [...positions].map(x=>`M${x} 4V16`).join(" ");
}
