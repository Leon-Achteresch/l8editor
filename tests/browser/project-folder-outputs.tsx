import { useState } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { mockIPC } from "@tauri-apps/api/mocks";
import { z } from "zod";
import { RenderQueuePanel } from "../../src/editor/timeline/RenderQueuePanel";
import { Button } from "../../src/components/ui/button";
import { MotionProvider } from "../../src/providers/motion-provider";
import "../../src/App.css";
import "../../src/editor/workspace.css";
import "../../src/editor/timeline/layer-timeline.css";

const comp={id:1,name:"Titel DE",width:1920,height:1080,frameRate:25,duration:5,layers:[]};
const items=[{id:4,compName:"Titel DE"},{id:5,compName:"Titel EN"}].map(item=>({...item,status:"Queued",statusLabel:"Queued",outputPath:`/alt/${item.id}/Titel.mp4`,renderSettingsSummary:"Beste Qualität",outputModuleSummary:"H.264",extraOutputs:[]}));
Object.defineProperty(globalThis,"isTauri",{value:true,configurable:true});
mockIPC((command,args)=>{
  if(command!=="l8engine_call")throw new Error("Unerwarteter synthetischer Aufruf");
  const call=z.object({command:z.string(),params:z.unknown()}).parse(args);
  if(call.command==="renderQueue.list")return {items,rendering:false};
  if(call.command!=="renderQueue.previewProjectFolders")throw new Error("Diese Fixture schreibt keine Projekte oder Dateien.");
  const request=z.object({root:z.string(),items:z.array(z.number())}).parse(call.params);
  if(!request.root.startsWith("/")||request.root.includes(".."))throw new Error("Zielordner muss absolut sein, ohne Traversal oder Vorlagenzeichen.");
  return {revision:20,prefsRevision:1,requestedRoot:request.root,root:request.root,items:items.filter(item=>request.items.includes(item.id)).map(item=>{
    const relativeFolder=`Titelpaket/${item.id===4?"Deutsch":"English"}`;const path=`${request.root}/${relativeFolder}/Titel.mp4`;
    return {item:item.id,comp:item.id-3,compName:item.compName,relativeFolder,before:item.outputPath,template:"[compName].mp4",path,outputs:[path]};
  })};
});
const client=new QueryClient({defaultOptions:{queries:{retry:false}}});
function ProjectFolderOutputFixture(){
  const [generation,setGeneration]=useState(1);
  return <main className="editor studio-editor" style={{padding:16,minWidth:0}}><h1>l8editor · Projektordner</h1><p>Synthetische UI-Testdaten · keine realen Dateien oder Projekte ändern</p><Button variant="ghost" size="sm" onClick={()=>setGeneration(value=>value+1)}>Projekt wechseln</Button><div className="studio-panel" style={{height:720,marginTop:16,minWidth:0,overflow:"hidden"}}><RenderQueuePanel key={generation} comp={comp} active busy={false} revision={generation} execute={async(command,params)=>{
    if(command!=="renderQueue.applyProjectFolders")throw new Error("Nur synthetische Zielübernahme in dieser Fixture.");
    const data=z.object({freezeNames:z.literal(true),preview:z.object({items:z.array(z.object({item:z.number(),path:z.string()}))})}).parse(params);
    for(const target of data.preview.items){const item=items.find(item=>item.id===target.item);if(item)item.outputPath=target.path;}
    return true;
  }}/></div></main>;
}
const root=document.getElementById("root");if(!root)throw new Error("Fehlendes Testwurzelelement");
createRoot(root).render(<MotionProvider><QueryClientProvider client={client}><ProjectFolderOutputFixture/></QueryClientProvider></MotionProvider>);
