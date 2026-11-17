import { useLayoutEffect, useRef } from "react";
import type { TextReplaceFlow } from "../types/text-replace";

// Only the action the user started may move focus, and only while they have not
// moved to another control. Unmounting on a context change discards that intent.
export function useTextReplaceFocus(flow: TextReplaceFlow) {
  const stageRef=useRef<HTMLDivElement>(null);
  const errorRef=useRef<HTMLParagraphElement>(null);
  const origin=useRef<Element|null>(null);
  const request=(action:()=>Promise<void>)=>{
    origin.current=document.activeElement;
    return action();
  };
  useLayoutEffect(()=>{
    if(flow.pending || !origin.current || (!flow.error && !flow.search && !flow.plan))return;
    const initiator=origin.current;origin.current=null;
    const active=document.activeElement;
    // Radix restores focus to the dialog when the submitting fieldset disables
    // its focused button. This fallback is not a new user-chosen control.
    const dialog=stageRef.current?.closest('[role="dialog"]');
    if(active!==initiator && active!==document.body && active!==dialog && !stageRef.current?.contains(active))return;
    (flow.error ? errorRef.current : stageRef.current)?.focus({preventScroll:true});
  },[flow.pending,flow.error,flow.search,flow.plan]);
  return {stageRef,errorRef,find:()=>request(flow.find),preview:()=>request(flow.preview)};
}
