import { useMemo, useRef, useState } from "react";
import { keySelectionBatch } from "../../inspector/lib/properties";
import { nearestKeyframe } from "../lib/keyframe-navigation";
import type { KeyframeControlsProps } from "../types/keyframes";

export function useKeyframeNavigation({property,context,entries}:KeyframeControlsProps) {
  const visible=useMemo(()=>entries.filter(entry=>entry.time>=0&&entry.time<context.duration),[entries,context.duration]);
  const [preview,setPreview]=useState<number|null>(null);
  const [pending,setPending]=useState(false);
  const [error,setError]=useState<string|null>(null);
  const locked=useRef(false);
  const source=`${context.comp}:${context.layer}:${property.path}:${context.start}:${context.stretch}`;
  const currentSource=useRef({source});
  if(currentSource.current.source!==source)currentSource.current={source};
  const token=currentSource.current;
  const [previewSource,setPreviewSource]=useState(token);
  if(previewSource!==token){setPreviewSource(token);setPreview(null);setError(null);}
  const index=nearestKeyframe(visible,preview??context.time),entry=visible[index];
  const select=async(next:number,toggle=false)=>{
    const selected=visible[next];if(context.busy||locked.current||!selected)return;
    locked.current=true;setPending(true);setError(null);setPreview(selected.time);
    try {
      const success=await context.execute("engine.batch",keySelectionBatch(property,context,selected.key.time,toggle));
      if(currentSource.current===token && !success)setError("Keyframe konnte nicht ausgewählt werden.");
    } catch {
      if(currentSource.current===token)setError("Keyframe konnte nicht ausgewählt werden.");
    } finally {
      locked.current=false;setPending(false);
      if(currentSource.current===token)setPreview(null);
    }
  };
  return {visible,index,entry,preview,pending,error,setPreview,select,selectTime:(time:number,toggle=false)=>select(nearestKeyframe(visible,time),toggle)};
}
