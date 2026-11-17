import { useState } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient,QueryClientProvider } from "@tanstack/react-query";
import { mockIPC } from "@tauri-apps/api/mocks";
import { z } from "zod";
import { ProjectWorkspace } from "../../src/editor/project/ProjectWorkspace";
import { Button } from "../../src/components/ui/button";
import { MotionProvider } from "../../src/providers/motion-provider";
import "../../src/App.css";
import "../../src/editor/workspace.css";

Object.defineProperty(globalThis,"isTauri",{value:true,configurable:true});
mockIPC((command,args)=>{
 if(command!=="l8engine_call")throw new Error("Nur synthetische Leseabfragen verfügbar.");
 if(args?.command==="l8.thumbnail")return null;
 if(args?.command!=="project.colorContext")throw new Error("Keine Projektänderung in dieser Fixture.");
 const {item}=z.object({item:z.number()}).parse(args.params);
 const proxy=item===3;
 return {revision:7,prefsRevision:2,item:{id:item,name:proxy?"Wide gamut · Proxy":"Unknown camera",type:"Video"},source:{scope:proxy?"proxy":"original",profile:proxy?{id:"p3",label:"Display P3"}:null,originalProfile:proxy?{id:"rec709",label:"HDTV (Rec. 709)"}:null,inputProfile:{id:proxy?"p3":"srgb",label:proxy?"Display P3":"sRGB IEC61966-2.1"},linearLight:false,preserveRgb:false,proxyPresent:proxy},project:{engine:"ocio",workingSpace:{id:"acescg",label:"ACEScg"},workingLinear:true,blendLinear:true,outputSpace:{id:"srgb",label:"sRGB IEC61966-2.1"},workingGamma:null},viewer:{displayColorManagement:true,displayConfigured:"p3",displayRecognized:true,displayResolved:{id:"p3",label:"Display P3"},simulation:"HDTV (Rec. 709)",simulationPreserveRgb:false}};
});
const client=new QueryClient({defaultOptions:{queries:{retry:false}}});
function SourceColorFixture(){
 const [generation,setGeneration]=useState(1);
 const project={path:null,dirty:false,time:0,selectedLayers:[],items:[{id:2,name:"Unknown camera",type:"Video"},{id:3,name:"Wide gamut · Proxy",type:"Video"}]};
 return <main className="editor studio-editor" style={{padding:16}}><h1>l8editor · Farbkontext</h1><p>Synthetische UI-Testdaten · keine Datei-/Projektänderung</p><Button variant="ghost" size="sm" onClick={()=>setGeneration(generation+1)}>Projekt wechseln</Button><div className="studio-panel" style={{width:340,maxWidth:"100%",height:620,marginTop:16}}><ProjectWorkspace project={project} active busy={false} generation={generation} revision={1} execute={async()=>false}/></div></main>;
}
const root=document.getElementById("root");if(!root)throw new Error("Fehlendes Testwurzelelement");
createRoot(root).render(<MotionProvider><QueryClientProvider client={client}><SourceColorFixture/></QueryClientProvider></MotionProvider>);
