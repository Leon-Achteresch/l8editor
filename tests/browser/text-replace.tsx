import { Profiler,useState } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient,QueryClientProvider } from "@tanstack/react-query";
import { mockIPC } from "@tauri-apps/api/mocks";
import { z } from "zod";
import { ProjectWorkspace } from "../../src/editor/project/ProjectWorkspace";
import { Button } from "../../src/components/ui/button";
import { MotionProvider } from "../../src/providers/motion-provider";
import { SharedTooltipProvider } from "../../src/components/interaction/SharedTooltipProvider";
import { textMatchSchema,textReplacePlanSchema,textSearchSchema } from "../../src/editor/project/text-replace/lib/text-replace";
import documents from "../../src/editor/project/text-replace/test/documents.json";
import type { TextReplaceRenderMetric } from "./types/text-replace-fixtures";
import type { TextReplacePlan } from "../../src/editor/project/text-replace/types/text-replace";
import "../../src/App.css";
import "../../src/editor/workspace.css";

let revision=14;
let failNextSearch=false;
// Explicit local stress fixture: 128 real component targets and exactly 200 hits.
if(new URLSearchParams(location.search).has("large")) {
  const template=documents.layers[0];const style=template?.before.runs[0]?.style;if(!template || !style)throw new Error("Missing test document/style");
  documents.comps=[{id:20,name:"128 synthetische Textebenen"}];documents.skipped=[];
  documents.layers=Array.from({length:128},(_,i)=>{
    const layer=structuredClone(template);const text="Sale ".repeat(i<72?2:1);
    return {...layer,comp:20,layer:100+i,prop:1000+i,layerName:`Testtext ${i+1}`,before:{...layer.before,text,runs:[{len:Array.from(text).length,style}],paras:[]}};
  });
}
const renderMetrics:TextReplaceRenderMetric[]=[];
window.n20RenderMetrics=renderMetrics;
const LIMIT={comps:32,layers:2000,textLayers:128,documentBytes:64000,totalBytes:256000,matches:200,inputChars:256};
function findHits(layer:(typeof documents.layers)[number],needle:string) {
  const chars=Array.from(layer.before.text);const pattern=Array.from(needle);const hits=[];
  const runs=layer.before.runs.reduce<{start:number;end:number;style:{font:string;style:string}}[]>((all,run)=>[...all,{start:all.at(-1)?.end ?? 0,end:(all.at(-1)?.end ?? 0)+run.len,style:run.style}],[]);
  for(let i=0;i+pattern.length<=chars.length;) {
    if(chars.slice(i,i+pattern.length).join("")!==needle){i++;continue;}
    const run=runs.find(r=>r.start<=i && i+pattern.length<=r.end);
    hits.push(run?{start:i,end:i+pattern.length,supported:true,style:{...run.style,size:layer.before.size},reason:null}:{start:i,end:i+pattern.length,supported:false,style:null,reason:"Treffer überschreitet Zeichenstilgrenze"});
    i+=pattern.length;
  }
  return hits;
}
function search(comps:number[],needle:string) {
  if(!needle)throw new Error("Suchtext fehlt.");
  if(!comps.length || new Set(comps).size!==comps.length || comps.some(id=>!documents.comps.some(c=>c.id===id)))throw new Error("Synthetisches Ziel fehlt.");
  const layers=comps.flatMap(id=>documents.layers.filter(l=>l.comp===id));const skipped=comps.flatMap(id=>documents.skipped.filter(l=>l.comp===id));
  const compList=comps.flatMap(id=>documents.comps.filter(c=>c.id===id));
  const targets=layers.map(l=>({comp:l.comp,compName:compList.find(c=>c.id===l.comp)?.name ?? "",layer:l.layer,layerName:l.layerName,prop:l.prop,before:l.before,hits:findHits(l,needle)})).filter(t=>t.hits.length);
  return textSearchSchema.parse({revision,comps:compList,needle,scannedLayers:layers.length+skipped.length+comps.length,textLayers:layers.length+skipped.length,
    total:targets.reduce((n,t)=>n+t.hits.length,0),targets,unsupported:skipped,limits:LIMIT});
}
const previewRequest=z.object({comps:z.array(z.number()),needle:z.string(),selected:z.array(textMatchSchema),replacement:z.string(),expectedSearch:textSearchSchema}).strict();
function preview(params:unknown) {
  const r=previewRequest.parse(params);const original=search(r.comps,r.needle);
  if(JSON.stringify(original)!==JSON.stringify(r.expectedSearch))throw new Error("Suchübersicht veraltet.");
  const changes=original.targets.filter(t=>r.selected.some(m=>m.comp===t.comp && m.layer===t.layer)).map(t=>{
    const hits=r.selected.filter(m=>m.comp===t.comp && m.layer===t.layer);const chars=Array.from(t.before.text);
    for(const h of [...hits].sort((a,b)=>b.start-a.start))chars.splice(h.start,h.end-h.start,...Array.from(r.replacement));
    return {comp:t.comp,layer:t.layer,prop:t.prop,before:t.before,after:{...t.before,text:chars.join("")},matches:hits.length};
  });
  return textReplacePlanSchema.parse({search:original,selected:r.selected,replacement:r.replacement,changes,changedTargets:changes.filter(c=>c.before.text!==c.after.text).length});
}
Object.defineProperty(globalThis,"isTauri",{value:true,configurable:true});
mockIPC((command,args)=>{
  if(command!=="l8engine_call")throw new Error("Nur synthetische IPC.");
  const call=z.object({command:z.string(),params:z.unknown()}).parse(args);
  if(call.command==="text.searchContent") {if(failNextSearch){failNextSearch=false;throw new Error("Synthetischer Suchfehler · erneut suchen");}const r=z.object({comps:z.array(z.number()),needle:z.string()}).strict().parse(call.params);return search(r.comps,r.needle);}
  if(call.command==="text.replacePlan")return preview(call.params);
  if(call.command==="l8.thumbnail")return null;
  throw new Error("Für diese Prüfung nicht verfügbare synthetische Nebenabfrage.");
});
function TextReplaceFixture() {
  const [generation,setGeneration]=useState(1);const [displayRevision,setDisplayRevision]=useState(revision);const [result,setResult]=useState("Keine Änderung");
  const [texts,setTexts]=useState<TextReplacePlan["changes"]>([]);
  const project={path:null,dirty:false,time:0,selectedLayers:[],items:documents.comps.map(c=>({...c,type:"Composition"}))};
  return <main className="editor studio-editor" style={{padding:16,minWidth:0}}>
    <h1>l8editor · Explizite Textersetzung</h1><p>Synthetischer Projekt-/IPC-Pfad · z. B. Sale · kein nativer GUI-/Pixelproof</p>
    <Button size="sm" variant="ghost" onClick={()=>{failNextSearch=true;}}>Nächste Suche scheitert synthetisch</Button>
    <Button size="sm" variant="ghost" onClick={()=>{revision++;setDisplayRevision(revision);setGeneration(g=>g+1);setResult("Keine Änderung");setTexts([]);}}>Projekt wechseln</Button>
    <output>{result}</output>{texts.map(change=><pre key={`${change.comp}:${change.layer}`}>{change.after.text}</pre>)}
    <div style={{width:360,maxWidth:"100%",height:450,marginTop:16}}><ProjectWorkspace project={project} generation={generation} revision={displayRevision} active busy={false} execute={async(command,params)=>{
      if(command!=="text.replaceMatches")throw new Error("Nur synthetische Textersetzung erlaubt.");
      const r=z.object({comps:z.array(z.number()),needle:z.string(),selected:z.array(textMatchSchema),replacement:z.string(),expectedPlan:textReplacePlanSchema,confirmReplace:z.literal(true)}).strict().parse(params);
      const checked=preview({comps:r.comps,needle:r.needle,selected:r.selected,replacement:r.replacement,expectedSearch:r.expectedPlan.search});
      if(JSON.stringify(checked)!==JSON.stringify(r.expectedPlan))throw new Error("Ersetzungsplan veraltet.");
      for(const change of checked.changes){const layer=documents.layers.find(l=>l.comp===change.comp && l.layer===change.layer);if(layer)layer.before={...layer.before,text:change.after.text};}
      setTexts(checked.changes);setResult(`${checked.changedTargets} Ziele · ${checked.selected.length} bestätigte Treffer gemeinsam ersetzt`);
      revision++;setDisplayRevision(revision);return true;
    }} /></div>
  </main>;
}
const root=document.getElementById("root");if(!root)throw new Error("Fehlendes Testwurzelelement");
createRoot(root).render(<MotionProvider><QueryClientProvider client={new QueryClient()}><SharedTooltipProvider><Profiler id="n20-fixture" onRender={(_id,phase,actualDuration,baseDuration,_startTime,commitTime)=>renderMetrics.push({phase,actualDuration,baseDuration,commitTime})}><TextReplaceFixture /></Profiler></SharedTooltipProvider></QueryClientProvider></MotionProvider>);
