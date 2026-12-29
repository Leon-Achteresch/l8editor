import { ChevronLeft, ChevronRight, Trash2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/interaction/IconButton";
import { isKeySelected, keyEditBatch } from "../inspector/lib/properties";
import { useKeyframePage } from "./hooks/use-keyframe-page";
import { LoopSetup } from "./loop/LoopSetup";
import type { KeyframeControlsProps } from "./types/keyframes";

export function KeyframeEditor(props:KeyframeControlsProps) {
  const {property,context,entries}=props;
  const {pages,page,draft,change,move,reset,invalid,start,visible}=useKeyframePage(props);
  return <div className="keyframe-editor">
    {pages>1&&<div className="keyframe-pagination">
      <span>{start+1}–{start+visible.length} / {entries.length}</span>
      <IconButton size="icon-xs" icon={<ChevronLeft size={13}/>} title={`${property.name} vorige Keyframe-Seite`} tooltip="Vorige Seite" disabled={context.busy||page<=1} onClick={()=>move(page-1)}/>
      <Input type="number" min={1} max={pages} step={1} aria-label={`${property.name} Keyframe-Seite`} aria-invalid={invalid} value={draft} readOnly={context.busy} onChange={event=>change(event.target.value)} onBlur={reset} onKeyDown={event=>{if(event.key==="Escape"){event.preventDefault();event.stopPropagation();reset();}}}/>
      <span>/ {pages}</span>
      <IconButton size="icon-xs" icon={<ChevronRight size={13}/>} title={`${property.name} nächste Keyframe-Seite`} tooltip="Nächste Seite" disabled={context.busy||page>=pages} onClick={()=>move(page+1)}/>
    </div>}
    {visible.map(({key,time})=><div className="keyframe-row" key={key.time} data-selected={isKeySelected(property,context,key.time)}>
      <span>{time.toFixed(3)} s{isKeySelected(property,context,key.time)&&<span className="sr-only"> ausgewählt</span>}</span>
      <Button size="xs" variant="ghost" type="button" disabled={context.busy} aria-label={`${property.name} Easy Ease bei ${time.toFixed(3)} Sekunden`} onClick={()=>{void context.execute("engine.batch",keyEditBatch(property,context,key.time,"keys.easyEase"));}}>Ease</Button>
      <Button size="xs" variant="ghost" type="button" disabled={context.busy} aria-label={`${property.name} linear bei ${time.toFixed(3)} Sekunden`} onClick={()=>{void context.execute("engine.batch",keyEditBatch(property,context,key.time,"keys.interpolation",{interpolation:"linear"}));}}>Linear</Button>
      <IconButton size="icon-xs" icon={<Trash2 size={12}/>} title={`${property.name} Keyframe bei ${time.toFixed(3)} Sekunden löschen`} tooltip="Keyframe löschen" disabled={context.busy} onClick={()=>{void context.execute("engine.batch",keyEditBatch(property,context,key.time,"keys.delete"));}}/>
    </div>)}
    <LoopSetup property={property} context={context}/>
  </div>;
}
