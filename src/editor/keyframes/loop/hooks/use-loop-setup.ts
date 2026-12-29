import { useEffect,useRef,useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { errorMessage } from "@/lib/error-message";
import { readLoopPlan } from "../lib/loop-setup";
import { requireSavedPropertyDrafts } from "../lib/pending-property-draft";
import type { LoopPlan,LoopSetupFormProps } from "../types/loop-setup";

export function useLoopSetup(props:LoopSetupFormProps) {
  const query=useQueryClient();
  const [period,setPeriod]=useState(String(props.source.previousSettings?.periodSeconds ?? props.source.rangeDuration));
  const [offset,setOffset]=useState(String(props.source.previousSettings?.offsetSeconds ?? 0));
  const [plan,setPlan]=useState<LoopPlan|null>(null);const [confirmed,setConfirmed]=useState(false);
  const [pending,setPending]=useState(false);const [error,setError]=useState<string|null>(null);
  const lock=useRef(false);const mounted=useRef(true);
  useEffect(()=>{mounted.current=true;return ()=>{mounted.current=false;};},[]);
  const disabled=props.context.busy || pending;
  const p=Number(period),o=Number(offset);
  const valid=period.trim()!=="" && offset.trim()!=="" && Number.isFinite(p) && Number.isFinite(o) && p>=0.001 && p<=86400 && Math.abs(o)<=86400;
  const invalidate=()=>{setPlan(null);setConfirmed(false);setError(null);};
  const run=async(task:()=>Promise<void>)=>{
    if(disabled || lock.current)return;lock.current=true;setPending(true);setError(null);
    try{requireSavedPropertyDrafts();await task();}catch(cause){if(mounted.current){setPlan(null);setConfirmed(false);setError(errorMessage(cause,"Loop konnte nicht eingerichtet werden."));}}
    finally{lock.current=false;if(mounted.current)setPending(false);}
  };
  return {period,offset,plan,confirmed,setConfirmed,pending,disabled,error,valid,
    changePeriod:(value:string)=>{if(disabled || lock.current)return;invalidate();setPeriod(value);},
    changeOffset:(value:string)=>{if(disabled || lock.current)return;invalidate();setOffset(value);},
    preview:()=>run(async()=>{
      if(!valid)return;invalidate();
      const value=await query.fetchQuery({queryKey:["key-loop-plan",props.context.projectGeneration,props.source,p,o],queryFn:()=>readLoopPlan(props.source,p,o),staleTime:0,gcTime:0,retry:false});
      if(mounted.current)setPlan(value);
    }),
    apply:()=>run(async()=>{
      if(!plan?.changed || !confirmed)return;props.onApplying(true);setConfirmed(false);
      try {
        const success=await props.context.execute("keys.setupLoop",{target:plan.source.target,periodSeconds:plan.settings.periodSeconds,offsetSeconds:plan.settings.offsetSeconds,expectedPlan:plan,confirmLoop:true});
        if(mounted.current){if(success)props.onClose();else throw new Error("Loop nicht übernommen. Keyframe-Bereich neu öffnen und prüfen.");}
      }finally{if(mounted.current){props.onApplying(false);setPlan(null);}}
    }),
  };
}
