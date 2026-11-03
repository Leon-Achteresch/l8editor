import { useMemo, useRef } from "react";
import { Input } from "@/components/ui/input";
import { useKeyframeNavigation } from "./hooks/use-keyframe-navigation";
import { keyframeDensityPath } from "./lib/keyframe-navigation";
import type { KeyframeControlsProps } from "./types/keyframes";

const ASSISTIVE_STEP_TOLERANCE = 1.5;
const KEYBOARD_PAGE_STEP = 10;

export function KeyframeOverview(props:KeyframeControlsProps) {
  const {property,context,entries}=props;
  const {visible,index,entry,preview,pending,error,setPreview,select,selectTime}=useKeyframeNavigation(props);
  const density=useMemo(()=>keyframeDensityPath(entries,context.duration),[entries,context.duration]);
  const cancelledGesture=useRef(false);
  const pointerActive=useRef(false);
  const disabled=context.busy||pending||!entry;
  const selectedCount=context.selectedKeys?.filter(key=>key.layer===context.layer&&key.prop===property.uid).length??0;
  return <div className="keyframe-overview">
    <div className="keyframe-overview-track">
      <svg viewBox="0 0 1000 20" preserveAspectRatio="none" aria-hidden="true"><path d={density}/></svg>
      <Input type="range" aria-label={`${property.name} Keyframe auswählen`} aria-description="Pfeiltasten: nächster Keyframe. Umschalt: Mehrfachauswahl." aria-valuetext={entry?`${entry.time.toFixed(3)} Sekunden, Keyframe ${index+1} von ${visible.length}`:"Keine Keyframes im Zeitbereich"} min={0} max={context.duration} step={1/context.frameRate} value={preview??entry?.time??0} disabled={!entry} aria-disabled={disabled} tabIndex={disabled?-1:0}
        onBlur={()=>{pointerActive.current=false;cancelledGesture.current=true;setPreview(null);}}
        onPointerDown={event=>{if(event.button===0){pointerActive.current=true;cancelledGesture.current=false;}}}
        onChange={event=>{
          if(disabled)return;const value=event.target.valueAsNumber;if(!Number.isFinite(value))return;
          if(pointerActive.current){if(!cancelledGesture.current)setPreview(value);return;}
          const difference=value-(entry?.time??value);
          if(difference!==0&&Math.abs(difference)<=ASSISTIVE_STEP_TOLERANCE/context.frameRate)void select(Math.max(0,Math.min(visible.length-1,index+Math.sign(difference))));
          else void selectTime(value);
        }}
        onPointerCancel={()=>{cancelledGesture.current=true;setPreview(null);queueMicrotask(()=>{pointerActive.current=false;});}}
        onPointerUp={event=>{if(event.button!==0)return;if(!cancelledGesture.current)void selectTime(event.currentTarget.valueAsNumber,event.shiftKey||event.metaKey||event.ctrlKey);queueMicrotask(()=>{pointerActive.current=false;});}}
        onKeyDown={event=>{
          if(event.key==="Escape"&&!event.nativeEvent.isComposing){event.preventDefault();event.stopPropagation();cancelledGesture.current=true;setPreview(null);return;}
          const next:Record<string,number>={ArrowRight:index+1,ArrowUp:index+1,ArrowLeft:index-1,ArrowDown:index-1,PageUp:index+KEYBOARD_PAGE_STEP,PageDown:index-KEYBOARD_PAGE_STEP,Home:0,End:visible.length-1};
          const value=next[event.key];if(value===undefined||event.nativeEvent.isComposing)return;
          if(disabled){event.preventDefault();return;}
          event.preventDefault();event.stopPropagation();void select(Math.max(0,Math.min(visible.length-1,value)),event.shiftKey||event.metaKey||event.ctrlKey);
        }}/>
    </div>
    <span>{entry?`${entry.time.toFixed(3)} s · ${index+1} / ${visible.length}${selectedCount?` · ${selectedCount} gewählt`:""}`:"Keine Keyframes im Zeitbereich"}</span>
    {error&&<p role="alert">{error}</p>}
  </div>;
}
