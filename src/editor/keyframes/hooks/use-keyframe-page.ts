import { useState } from "react";
import { KEYFRAME_PAGE_SIZE, nearestKeyframe } from "../lib/keyframe-navigation";
import type { KeyframeControlsProps } from "../types/keyframes";

export function useKeyframePage({property,context,entries}:KeyframeControlsProps) {
  const initial=Math.floor(Math.max(0,nearestKeyframe(entries,context.time))/KEYFRAME_PAGE_SIZE)+1;
  const pages=Math.max(1,Math.ceil(entries.length/KEYFRAME_PAGE_SIZE));
  const [page,setPage]=useState(initial);
  const [draft,setDraft]=useState(String(initial));
  const source=`${context.comp}:${context.layer}:${property.path}:${context.time}`;
  const [previousSource,setPreviousSource]=useState(source);
  const current=Math.min(page,pages);
  if(previousSource!==source){setPreviousSource(source);setPage(initial);setDraft(String(initial));}
  else if(page>pages){setPage(pages);setDraft(String(pages));}
  const change=(value:string)=>{
    if(context.busy)return;
    setDraft(value);const number=Number(value);
    if(value.trim()&&Number.isInteger(number)&&number>=1&&number<=pages)setPage(number);
  };
  const move=(value:number)=>{const next=Math.max(1,Math.min(pages,value));setPage(next);setDraft(String(next));};
  const start=(current-1)*KEYFRAME_PAGE_SIZE;
  return {pages,page:current,draft,change,move,reset:()=>setDraft(String(current)),invalid:!draft.trim()||!Number.isInteger(Number(draft))||Number(draft)<1||Number(draft)>pages,start,visible:entries.slice(start,start+KEYFRAME_PAGE_SIZE)};
}
