// Development-only entry: real Tauri IPC, no mock, auth, restore or file access.
import { useState } from "react";
import { createRoot } from "react-dom/client";
import { getIdentifier } from "@tauri-apps/api/app";
import { QueryClient,QueryClientProvider } from "@tanstack/react-query";
import { z } from "zod";
import { ProjectWorkspace } from "../../src/editor/project/ProjectWorkspace";
import { engineCall,snapshotSchema } from "../../src/editor/lib/engine";
import { editorStateSchema } from "../../src/editor/lib/editor-state";
import { Button } from "../../src/components/ui/button";
import { MotionProvider } from "../../src/providers/motion-provider";
import { SharedTooltipProvider } from "../../src/components/interaction/SharedTooltipProvider";
import { textSearchSchema } from "../../src/editor/project/text-replace/lib/text-replace";
import type { NativeTextReplaceFixtureProps } from "./types/text-replace-fixtures";
import "../../src/App.css";
import "../../src/editor/workspace.css";

const expectedIdentifier="com.leon.l8editor.n20integration";
const targets:{comp:number;layer:number}[]=[];
async function seed() {
  if(!import.meta.env.DEV || await getIdentifier()!==expectedIdentifier)throw new Error("Nur isolierter N20-Developmentbuild erlaubt.");
  const original=snapshotSchema.parse(await engineCall("l8.snapshot"));
  if(original.project.path!==null)throw new Error("Keine gespeicherten Projekte erlaubt.");
  const existing=original.project.items.filter(item=>item.type!=="Folder");
  // A Vite reload may reconnect only to the two known, in-memory test comps.
  if(existing.length) {
    if(existing.length!==2 || existing.some(item=>item.type!=="Composition" || !["Native Title","Native Title 2"].includes(item.name)))throw new Error("Unbekannte Testsession abgewiesen.");
    for(const item of existing){const comp=z.object({layers:z.array(z.object({id:z.number()}))}).passthrough().parse(await engineCall("comp.info",{comp:item.id}));
      if(comp.layers.length!==1)throw new Error("Unbekannte Testebenen abgewiesen.");
      for(const layer of comp.layers)targets.push({comp:item.id,layer:layer.id});
    }
    return original;
  }
  for(const name of ["Native Title","Native Title"]) {
    const {comp}=z.object({comp:z.number()}).passthrough().parse(await engineCall("comp.new",{name,width:160,height:90,duration:2,frameRate:25}));
    const {layer}=z.object({layer:z.number()}).passthrough().parse(await engineCall("layer.newText",{text:"Sale 🌿 Sale",edit:false}));
    targets.push({comp,layer});
  }
  return snapshotSchema.parse(await engineCall("l8.snapshot"));
}
async function readTexts() {
  const search=textSearchSchema.parse(await engineCall("text.searchContent",{comps:targets.map(t=>t.comp),needle:"🌿"}));
  return search.targets.map(t=>({comp:t.comp,layer:t.layer,text:t.before.text,font:t.before.font,style:t.before.style}));
}
function NativeTextReplaceFixture({initial}:NativeTextReplaceFixtureProps) {
  const [snapshot,setSnapshot]=useState(initial),[revision,setRevision]=useState(0),[busy,setBusy]=useState(false),[result,setResult]=useState("Native Session bereit"),[texts,setTexts]=useState<unknown>(null);
  const execute=async(command:string,params:Record<string,unknown>={})=>{
    if(busy)return false;setBusy(true);
    try {
      if(!["text.replaceMatches","edit.undo","edit.redo","comp.open"].includes(command))throw new Error("Nur N20-Testaktionen erlaubt.");
      const state=editorStateSchema.parse(await engineCall("l8.editorUpdate",{command,params,render:false,bindings:false,previous:{comp:snapshot.comp?.id,time:snapshot.project.time}}));
      setSnapshot(state.snapshot);setRevision(v=>v+1);setTexts(await readTexts());setResult(state.error ?? `${command}: ${state.commandSucceeded}`);return state.commandSucceeded===true;
    } catch(error){setResult(String(error));return false;}finally{setBusy(false);}
  };
  return <main className="editor studio-editor" style={{padding:16}}>
    <h1>N20 · isolierte native Tauri-/IPC-Session</h1><p>{expectedIdentifier} · echte Engine · keine Dateien/Cloud/Mocks</p>
    <Button disabled={busy} onClick={()=>void execute("edit.undo")}>Nativ Undo</Button>
    <Button disabled={busy} onClick={()=>void execute("edit.redo")}>Nativ Redo</Button>
    <output>{result}</output><pre aria-label="Native Textdaten">{JSON.stringify(texts,null,2)}</pre>
    <div style={{width:360,height:460}}><ProjectWorkspace project={snapshot.project} generation={1} revision={revision} active busy={busy} execute={execute} /></div>
  </main>;
}
const root=document.getElementById("root");if(!root)throw new Error("Testwurzel fehlt");
try {
  const initial=await seed();
  createRoot(root).render(<MotionProvider><QueryClientProvider client={new QueryClient()}><SharedTooltipProvider><NativeTextReplaceFixture initial={initial} /></SharedTooltipProvider></QueryClientProvider></MotionProvider>);
} catch(error){root.textContent=String(error);}
