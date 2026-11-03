import { useState } from "react";
import { changePathDraft, readPathDraft } from "../lib/path-input";
import type { PathCoordinate, PathDraft, PathInputProps, PathPointKind } from "../types/path-input";

export function usePathInput({draft,onChange}:PathInputProps) {
  const [selected,setSelected]=useState(0);
  const path=readPathDraft(draft)?.path;
  const selection=Math.max(0,Math.min(selected,(path?.vertices.length??1)-1));
  const change=(update:(value:PathDraft)=>PathDraft)=>onChange(current=>changePathDraft(current,update));
  const changeCoordinate=(kind:PathPointKind,axis:0|1,value:PathCoordinate)=>change(current=>{
    const points=current.vertices.map((_,index)=>current[kind][index]??[0,0]);
    return {...current,[kind]:points.map((point,index)=>index===selection?(axis===0?[value,point[1]]:[point[0],value]):point)};
  });
  return {path,selection,setSelected,changeCoordinate,setClosed:(closed:boolean)=>change(current=>({...current,closed}))};
}
