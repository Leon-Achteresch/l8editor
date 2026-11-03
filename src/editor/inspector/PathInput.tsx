import { MotionDisclosure } from "@/components/interaction/MotionDisclosure";
import { MotionTextarea } from "@/components/interaction/MotionTextarea";
import { StudioSelect } from "@/components/interaction/StudioSelect";
import { PathPointInput } from "./PathPointInput";
import { usePathInput } from "./hooks/use-path-input";
import { pathPreview } from "./lib/path-input";
import type { PathInputProps } from "./types/path-input";
import "./path-input.css";

export function PathInput(props:PathInputProps) {
  const {name,draft,busy,onChange}=props;
  const {path,selection,setSelected,changeCoordinate,setClosed}=usePathInput(props);
  const preview=path?pathPreview(path):null,point=path?.vertices[selection];
  return <div className="path-input">
    {path && <>
      {preview?<svg role="img" aria-label={`${name} Pfadvorschau`} className="path-input-preview" viewBox={preview.viewBox}><path d={preview.d} fill={path.closed?"currentColor":"none"} fillOpacity={.12} stroke="currentColor" strokeWidth={1.5} vectorEffect="non-scaling-stroke"/>{point && typeof point[0]==="number" && typeof point[1]==="number" && <circle cx={point[0]} cy={point[1]} r={preview.markerRadius} fill="currentColor"/>}</svg>:<span className="path-input-empty">{path.vertices.length?"Koordinaten prüfen":"Keine Punkte"}</span>}
      <MotionDisclosure title="Pfad bearbeiten" lazy>
        <div className="path-input-fields">
          <label>Pfad<StudioSelect aria-label={`${name} Pfadart`} disabled={busy} value={String(path.closed)} onValueChange={value=>setClosed(value==="true")} options={[{value:"true",label:"Geschlossen"},{value:"false",label:"Offen"}]}/></label>
          <label>Punkt<StudioSelect aria-label={`${name} Punkt`} disabled={busy || !point} value={selection} onValueChange={value=>setSelected(Number(value))} options={path.vertices.map((_,index)=>({value:index,label:`Punkt ${index+1}`}))}/></label>
          {point && <>
            <PathPointInput name={`${name} Punkt`} point={point} busy={busy} onChange={(axis,value)=>changeCoordinate("vertices",axis,value)}/>
            <MotionDisclosure title="Tangenten" lazy>
              <div className="path-input-tangents"><span>Eingehend</span><PathPointInput name={`${name} Eingang`} point={path.in_tangents[selection]??[0,0]} busy={busy} onChange={(axis,value)=>changeCoordinate("in_tangents",axis,value)}/>
                <span>Ausgehend</span><PathPointInput name={`${name} Ausgang`} point={path.out_tangents[selection]??[0,0]} busy={busy} onChange={(axis,value)=>changeCoordinate("out_tangents",axis,value)}/></div>
            </MotionDisclosure>
          </>}
        </div>
      </MotionDisclosure>
    </>}
    <MotionDisclosure title="Pfaddetails (JSON)" defaultOpen={!path} lazy><MotionTextarea aria-label={name} rows={6} readOnly={busy} value={draft} onChange={event=>onChange(event.target.value)} spellCheck={false}/></MotionDisclosure>
  </div>;
}
