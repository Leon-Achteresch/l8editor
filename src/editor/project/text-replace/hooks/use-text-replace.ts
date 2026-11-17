import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { errorMessage } from "@/lib/error-message";
import { matchKey, previewText, searchText, validLiteral } from "../lib/text-replace";
import { requireSavedTextDrafts } from "../lib/pending-text-draft";
import type { TextMatch, TextReplaceFormProps, TextReplacePlan, TextSearch } from "../types/text-replace";

export function useTextReplace(props: TextReplaceFormProps) {
  const query=useQueryClient();
  const [comps,setComps]=useState<number[]>([]); const [needle,setNeedle]=useState(""); const [replacement,setReplacement]=useState<string|null>(null);
  const [search,setSearch]=useState<TextSearch|null>(null); const [selected,setSelected]=useState<TextMatch[]>([]);
  const [plan,setPlan]=useState<TextReplacePlan|null>(null); const [confirmed,setConfirmed]=useState(false);
  const [pending,setPending]=useState(false); const [error,setError]=useState<string|null>(null);
  const lock=useRef(false); const mounted=useRef(true);
  useEffect(()=>{mounted.current=true;return ()=>{mounted.current=false;};},[]);
  const disabled=props.busy || pending;
  const invalidate=()=>{setPlan(null);setConfirmed(false);setError(null);};
  const resetSearch=()=>{invalidate();setSearch(null);setSelected([]);};
  const run=async (task:()=>Promise<void>)=>{
    if (lock.current || disabled) return;
    lock.current=true;setPending(true);setError(null);
    try {requireSavedTextDrafts();await task();} catch(cause) {if(mounted.current){setPlan(null);setConfirmed(false);setError(errorMessage(cause,"Textänderung fehlgeschlagen."));}}
    finally {lock.current=false;if(mounted.current)setPending(false);}
  };
  return {comps,needle,replacement,search,selected,plan,confirmed,setConfirmed,pending,disabled,error,
    editSelection:()=>{if(!disabled && !lock.current)invalidate();},
    canSearch:comps.length>0 && validLiteral(needle,true), canPreview:!!search && selected.length>0 && replacement!==null && validLiteral(replacement,false),
    toggleComp:(id:number)=>{if(disabled || lock.current)return;resetSearch();setComps(current=>current.includes(id)?current.filter(c=>c!==id):current.length<32?[...current,id]:current);},
    changeNeedle:(value:string)=>{if(disabled || lock.current)return;resetSearch();setNeedle(value);},
    changeReplacement:(value:string|null)=>{if(disabled || lock.current)return;invalidate();setReplacement(value);},
    toggleMatch:(match:TextMatch)=>{if(disabled || lock.current)return;invalidate();setSelected(current=>current.some(m=>matchKey(m)===matchKey(match))?current.filter(m=>matchKey(m)!==matchKey(match)):[...current,match]);},
    find:()=>run(async()=>{
      if(!comps.length || !validLiteral(needle,true))return;resetSearch();
      const data=await query.fetchQuery({queryKey:["text-search",props.generation,props.revision,comps,needle],queryFn:()=>searchText(comps,needle),staleTime:0,gcTime:0,retry:false});
      if(mounted.current)setSearch(data);
    }),
    preview:()=>run(async()=>{
      if(!search || !selected.length || replacement===null || !validLiteral(replacement,false))return;invalidate();
      const data=await query.fetchQuery({queryKey:["text-replace-plan",props.generation,props.revision,search,selected,replacement],queryFn:()=>previewText(search,selected,replacement),staleTime:0,gcTime:0,retry:false});
      if(mounted.current)setPlan(data);
    }),
    apply:()=>run(async()=>{
      if(!plan?.changedTargets || !confirmed)return;props.onApplying(true);setConfirmed(false);
      try {
        const success=await props.execute("text.replaceMatches",{comps:plan.search.comps.map(c=>c.id),needle:plan.search.needle,selected:plan.selected,replacement:plan.replacement,expectedPlan:plan,confirmReplace:true});
        if(mounted.current){if(success)props.onDone();else throw new Error("Ersetzung nicht übernommen. Erneut suchen und prüfen.");}
      } finally {if(mounted.current){props.onApplying(false);setPlan(null);}}
    }),
  };
}
