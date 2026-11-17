import { useState } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient,QueryClientProvider } from "@tanstack/react-query";
import { mockIPC } from "@tauri-apps/api/mocks";
import { z } from "zod";
import { RenderQueuePanel } from "../../src/editor/timeline/RenderQueuePanel";
import { Button } from "../../src/components/ui/button";
import { MotionProvider } from "../../src/providers/motion-provider";
import { deliveryDataSchema } from "../../src/editor/timeline/lib/delivery-profiles";
import fixture from "../../src/editor/timeline/test/delivery-profile.json";
import "../../src/App.css";
import "../../src/editor/workspace.css";
import "../../src/editor/timeline/layer-timeline.css";

const profile=deliveryDataSchema.parse(fixture);
const comp={id:1,name:"Title",width:1920,height:1080,frameRate:25,duration:5,layers:[]};
const items=[{id:4,compName:"Titel DE"},{id:5,compName:"Titel EN"}].map(item=>({...item,status:"Queued",statusLabel:"Queued",outputPath:`/synthetisch/${item.id}/Film.mp4`,renderSettingsSummary:"Beste Qualität",outputModuleSummary:"H.264",extraOutputs:[{summary:"PNG",outputPath:`/synthetisch/${item.id}/Film_[#####].png`}]}));
let nativeRevision=12;
Object.defineProperty(globalThis,"isTauri",{value:true,configurable:true});
mockIPC((command,args)=>{
 if(command!=="l8engine_call")throw new Error("Unbekannter synthetischer Aufruf.");
 const call=z.object({command:z.string(),params:z.unknown()}).parse(args);
 if(call.command==="renderQueue.list")return {items,rendering:false};
 if(call.command!=="renderQueue.deliveryProfile")throw new Error("Nur synthetische Profilabfragen verfügbar.");
 const request=z.object({item:z.number(),profile:deliveryDataSchema.optional()}).parse(call.params);
 const data=request.profile??profile;
 return {item:request.item,revision:nativeRevision,prefsRevision:2,profile:data,summaries:data.modules.map(module=>`${module.format=== "H264"?"H.264":"PNG-Sequenz"} · RGB`)};
});
const client=new QueryClient({defaultOptions:{queries:{retry:false}}});
function DeliveryProfileFixture(){
 const [generation,setGeneration]=useState(1);
 return <main className="editor studio-editor" style={{padding:16,minWidth:0}}><h1>l8editor · Lieferprofile</h1><p>Synthetische Projekt-/IPC-Daten · keine echten Ausgabedateien</p><Button variant="ghost" size="sm" onClick={()=>{nativeRevision++;setGeneration(value=>value+1);}}>Projekt wechseln</Button><div className="studio-panel" style={{height:720,marginTop:16,minWidth:0,overflow:"hidden"}}><RenderQueuePanel key={generation} comp={comp} active busy={false} revision={generation} execute={async(command,params)=>{
  if(command!=="renderQueue.applyDeliveryProfile")throw new Error("Nur synthetische Profilanwendung verfügbar.");
  const request=z.object({item:z.number(),expectedRevision:z.number(),expectedPrefsRevision:z.literal(2),confirmAppend:z.literal(true),profile:deliveryDataSchema}).parse(params);
  if(request.expectedRevision!==nativeRevision)throw new Error("Ziel ist veraltet.");
  const item=items.find(item=>item.id===request.item);if(!item)throw new Error("Ziel fehlt.");
  for(const module of request.profile.modules){const ordinal=item.extraOutputs.length+2;const sequence=module.format==="PngSequence";item.extraOutputs.push({summary:sequence?"PNG":"H.264",outputPath:item.outputPath.replace(/\.mp4$/,"")+`_${ordinal}`+(sequence?"_[#####].png":".mp4")});}
  nativeRevision++;setGeneration(value=>value+1);return true;
 }}/></div></main>;
}
const root=document.getElementById("root");if(!root)throw new Error("Fehlendes Testwurzelelement");
createRoot(root).render(<MotionProvider><QueryClientProvider client={client}><DeliveryProfileFixture/></QueryClientProvider></MotionProvider>);
