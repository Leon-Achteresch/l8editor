import { z } from "zod";
import { createRoot } from "react-dom/client";
import { useState } from "react";
import { mockIPC } from "@tauri-apps/api/mocks";
import { PropertyPanel } from "../../src/editor/inspector/PropertyPanel";
import { Button } from "../../src/components/ui/button";
import { MotionProvider } from "../../src/providers/motion-provider";
import { SharedTooltipProvider } from "../../src/components/interaction/SharedTooltipProvider";
import type { PropertyContext, PropertyGroup } from "../../src/editor/inspector/types/properties";
import "../../src/App.css";
import "../../src/editor/workspace.css";

Object.defineProperty(globalThis,"isTauri",{value:true,configurable:true});
mockIPC((command,args)=>{
  if(command!=="l8engine_call" || args?.command!=="prop.get") throw new Error("Nur synthetische Leseabfragen sind verfügbar.");
  const p=args.params;
  if(typeof p!=="object" || p===null || !("layer" in p)) throw new Error("Ungültige Testabfrage");
  const source=p.layer===2;
  return {revision:8,comp:1,layer:p.layer,uid:source?11:12,path:"transform/position",name:"Position",type:"vec3",value:source?[320,180,24]:[40,60,0],time:1,animated:!source,keyTime:source?null:0.5,keyMuted:false,hasExpression:!source};
});

function VectorValuesFixture(){
  const [target,setTarget]=useState(false);
  const [values,setValues]=useState([40,60,0]);
  const [generation,setGeneration]=useState(1);
  const context:PropertyContext={comp:1,layer:target?3:2,layerName:target?"Target":"Source",projectGeneration:generation,time:1,frameRate:30,duration:5,start:target?0:0,stretch:target?200:100,busy:false,execute:async(command,params)=>{if(command!=="prop.set" || !Array.isArray(params?.value))return false;setValues(z.tuple([z.number().finite(),z.number().finite(),z.number().finite()]).parse(params.value));return true}};
  const tree:PropertyGroup={uid:0,path:"",name:"Layer",children:[{uid:1,path:"transform",name:"Transform",children:[{uid:target?12:11,path:"transform/position",name:"Position",type:"vec3",value:target?values:[320,180,24],keys:target?[{time:0.5,value:values,in:"Bezier",out:"Bezier"}]:[],expression:target?"value + [0, 12, 0]":undefined}]}]};
  return <main className="editor studio-editor" style={{padding:16}}><h1>l8editor · Nur Vektorwerte</h1><p>Synthetische UI-Testdaten · keine Projektänderung</p><div style={{display:"flex",gap:8,flexWrap:"wrap",marginTop:20}}><Button variant="outline" size="sm" onClick={()=>setTarget(!target)}>{target?"Quelle wählen":"Ziel wählen"}</Button><Button variant="ghost" size="sm" onClick={()=>setGeneration(generation+1)}>Projekt wechseln</Button></div><section style={{width:320,maxWidth:"100%",marginTop:20}}><PropertyPanel tree={tree} context={context} name={target?"Target · vorhandener Key":"Source · statisch"}/></section></main>;
}
const root=document.getElementById("root");
if(!root)throw new Error("Fehlendes Testwurzelelement");
createRoot(root).render(<MotionProvider><SharedTooltipProvider><VectorValuesFixture/></SharedTooltipProvider></MotionProvider>);
