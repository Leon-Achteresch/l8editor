import { useState } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient,QueryClientProvider } from "@tanstack/react-query";
import { mockIPC } from "@tauri-apps/api/mocks";
import { z } from "zod";
import { ProjectWorkspace } from "../../src/editor/project/ProjectWorkspace";
import { Button } from "../../src/components/ui/button";
import { MotionProvider } from "../../src/providers/motion-provider";
import { SharedTooltipProvider } from "../../src/components/interaction/SharedTooltipProvider";
import { textMatchSchema,textReplacePlanSchema,textSearchSchema } from "../../src/editor/project/text-replace/lib/text-replace";
import fixture from "../../src/editor/project/text-replace/test/search.json";
import type { TextReplacePlan } from "../../src/editor/project/text-replace/types/text-replace";
import "../../src/App.css";
import "../../src/editor/workspace.css";

let revision=14;
function search(comps:number[],needle:string) {
  if(needle!=="AA")throw new Error("Diese synthetische Fixture verwendet wörtlich AA.");
  if(!comps.length || new Set(comps).size!==comps.length || comps.some(id=>!fixture.comps.some(c=>c.id===id)))throw new Error("Synthetisches Ziel fehlt.");
  const targets=comps.flatMap(id=>fixture.targets.filter(t=>t.comp===id));
  return textSearchSchema.parse({...fixture,revision,comps:comps.flatMap(id=>fixture.comps.filter(c=>c.id===id)),targets,total:targets.length*2,scannedLayers:targets.length,textLayers:targets.length});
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
  if(call.command==="text.searchContent") {const r=z.object({comps:z.array(z.number()),needle:z.string()}).strict().parse(call.params);return search(r.comps,r.needle);}
  if(call.command==="text.replacePlan")return preview(call.params);
  if(call.command==="l8.thumbnail")return null;
  throw new Error("Für diese Prüfung nicht verfügbare synthetische Nebenabfrage.");
});
function TextReplaceFixture() {
  const [generation,setGeneration]=useState(1);const [displayRevision,setDisplayRevision]=useState(revision);const [result,setResult]=useState("Keine Änderung");
  const [texts,setTexts]=useState<TextReplacePlan["changes"]>([]);
  const project={path:null,dirty:false,time:0,selectedLayers:[],items:fixture.comps.map(c=>({...c,type:"Composition"}))};
  return <main className="editor studio-editor" style={{padding:16,minWidth:0}}>
    <h1>l8editor · Explizite Textersetzung</h1><p>Synthetischer Projekt-/IPC-Pfad · Suche: AA · kein nativer GUI-/Pixelproof</p>
    <Button size="sm" variant="ghost" onClick={()=>{revision++;setDisplayRevision(revision);setGeneration(g=>g+1);setResult("Keine Änderung");setTexts([]);}}>Projekt wechseln</Button>
    <output>{result}</output>{texts.map(change=><pre key={change.comp}>{change.after.text}</pre>)}
    <div style={{width:360,maxWidth:"100%",height:450,marginTop:16}}><ProjectWorkspace project={project} generation={generation} revision={displayRevision} active busy={false} execute={async(command,params)=>{
      if(command!=="text.replaceMatches")throw new Error("Nur synthetische Textersetzung erlaubt.");
      const r=z.object({comps:z.array(z.number()),needle:z.string(),selected:z.array(textMatchSchema),replacement:z.string(),expectedPlan:textReplacePlanSchema,confirmReplace:z.literal(true)}).strict().parse(params);
      const checked=preview({comps:r.comps,needle:r.needle,selected:r.selected,replacement:r.replacement,expectedSearch:r.expectedPlan.search});
      if(JSON.stringify(checked)!==JSON.stringify(r.expectedPlan))throw new Error("Ersetzungsplan veraltet.");
      setTexts(checked.changes);setResult(`${checked.changedTargets} Ziele · ${checked.selected.length} bestätigte Treffer gemeinsam ersetzt`);
      revision++;setDisplayRevision(revision);return true;
    }} /></div>
  </main>;
}
const root=document.getElementById("root");if(!root)throw new Error("Fehlendes Testwurzelelement");
createRoot(root).render(<MotionProvider><QueryClientProvider client={new QueryClient()}><SharedTooltipProvider><TextReplaceFixture /></SharedTooltipProvider></QueryClientProvider></MotionProvider>);
