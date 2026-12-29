import { useState } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient,QueryClientProvider } from "@tanstack/react-query";
import { mockIPC } from "@tauri-apps/api/mocks";
import { z } from "zod";
import { Inspector } from "../../src/editor/inspector/Inspector";
import { Button } from "../../src/components/ui/button";
import { MotionProvider } from "../../src/providers/motion-provider";
import { SharedTooltipProvider } from "../../src/components/interaction/SharedTooltipProvider";
import { loopSourceSchema,loopPlanSchema } from "../../src/editor/keyframes/loop/lib/loop-setup";
import { syntheticLoopPlan } from "../../src/editor/keyframes/loop/test/plan";
import fixture from "../../src/editor/keyframes/loop/test/source.json";
import type { PropertyContext,PropertyGroup } from "../../src/editor/inspector/types/properties";
import type { LoopPlan } from "../../src/editor/keyframes/loop/types/loop-setup";
import "../../src/App.css";
import "../../src/editor/workspace.css";

let revision=14;let selected:number[]=[];let installed:LoopPlan|null=null;
function source() {
  if(JSON.stringify([...selected].sort((a,b)=>a-b))!==JSON.stringify([0,1]))throw new Error("Synthetisch: Keys bei2 und4 Kompositionssekunden wählen.");
  return loopSourceSchema.parse({...fixture,revision,expressionBefore:installed?.expression ?? null,previousSettings:installed?.settings ?? null,
    propertyJson:installed?JSON.stringify({...JSON.parse(fixture.propertyJson),expr:{text:installed.expression,enabled:true}}):fixture.propertyJson});
}
const previewRequest=z.object({target:loopSourceSchema.shape.target,periodSeconds:z.number(),offsetSeconds:z.number(),expectedSource:loopSourceSchema}).strict();
function preview(params:unknown) {
  const r=previewRequest.parse(params),current=source();
  if(JSON.stringify(r.expectedSource)!==JSON.stringify(current))throw new Error("Synthetischer Keyframe-Bereich veraltet.");
  return syntheticLoopPlan(current,r.periodSeconds,r.offsetSeconds);
}
Object.defineProperty(globalThis,"isTauri",{value:true,configurable:true});
mockIPC((command,args)=>{
  if(command!=="l8engine_call")throw new Error("Nur synthetische IPC.");
  const call=z.object({command:z.string(),params:z.unknown()}).parse(args);
  if(call.command==="keys.loopSource"){const t=loopSourceSchema.shape.target.parse(call.params);if(JSON.stringify(t)!==JSON.stringify(fixture.target))throw new Error("Ziel fehlt.");return source();}
  if(call.command==="keys.loopPlan")return preview(call.params);
  throw new Error("Für diese Prüfung nicht verfügbare synthetische Nebenabfrage.");
});
function KeyLoopFixture() {
  const [generation,setGeneration]=useState(1),[displayRevision,setDisplayRevision]=useState(revision),[selection,setSelection]=useState<number[]>([]),[time,setTime]=useState(2),[expression,setExpression]=useState<string|undefined>(),[result,setResult]=useState("Keine Änderung");
  const context:PropertyContext={projectGeneration:generation,revision:displayRevision,comp:1,layer:2,layerName:"Animated",time,frameRate:25,duration:10,start:2,stretch:200,busy:false,selectedKeys:selection.map(time=>({layer:2,prop:3,time})),execute:async(command,params)=>{
    if(command==="engine.batch") {
      const batch=z.object({steps:z.array(z.object({command:z.string(),params:z.record(z.string(),z.unknown())}))}).passthrough().parse(params);
      for(const step of batch.steps){
        if(step.command==="keys.select") {
          const r=z.object({keys:z.array(z.object({layer:z.literal(2),prop:z.literal("transform/rotation"),time:z.number()})),toggle:z.boolean().optional(),timeBase:z.literal("layer")}).passthrough().parse(step.params);
          for(const key of r.keys)selected=r.toggle?(selected.includes(key.time)?selected.filter(t=>t!==key.time):[...selected,key.time]):[key.time];setSelection([...selected]);
        }else if(step.command==="time.set")setTime(z.object({time:z.number()}).passthrough().parse(step.params).time);
        else throw new Error("Nur synthetische Keyauswahl erlaubt.");
      }return true;
    }
    if(command!=="keys.setupLoop")throw new Error("Nur synthetischer Loop erlaubt.");
    const r=z.object({target:loopSourceSchema.shape.target,periodSeconds:z.number(),offsetSeconds:z.number(),expectedPlan:loopPlanSchema,confirmLoop:z.literal(true)}).strict().parse(params);
    const checked=preview({target:r.target,periodSeconds:r.periodSeconds,offsetSeconds:r.offsetSeconds,expectedSource:r.expectedPlan.source});
    if(JSON.stringify(checked)!==JSON.stringify(r.expectedPlan))throw new Error("Synthetischer Loopplan veraltet.");
    installed=checked;setExpression(checked.expression);revision++;setDisplayRevision(revision);setResult(`Loop gesetzt · ${checked.settings.periodSeconds} s · Versatz ${checked.settings.offsetSeconds} s · 4 Keys unverändert`);return true;
  }};
  const tree:PropertyGroup={uid:0,path:"",name:"Layer",children:[{uid:4,path:"transform",name:"Transform",children:[{uid:3,path:"transform/rotation",name:"Rotation",type:"scalar",value:0,expression,keys:fixture.keys.map(k=>({time:k.layerSeconds,value:JSON.parse(k.valueJson).v,in:"Linear",out:"Linear"}))}]}]};
  return <main className="editor studio-editor" style={{padding:16,minWidth:0}}>
    <h1>l8editor · Loop aus Keyframe-Bereich</h1><p>Synthetische IPC · Keys bei2/4s mit Shift wählen · kein nativer GUI-/Renderproof</p>
    <Button size="sm" variant="ghost" onClick={()=>{selected=[];installed=null;revision++;setDisplayRevision(revision);setSelection([]);setExpression(undefined);setGeneration(g=>g+1);setResult("Keine Änderung");}}>Projekt wechseln</Button>
    <output>{result}</output><section style={{width:360,maxWidth:"100%",marginTop:16}}><Inspector tree={tree} context={context} name="Animated" expanded composition={null} tab="properties" onTabChange={()=>{}} /></section>
  </main>;
}
const root=document.getElementById("root");if(!root)throw new Error("Fehlendes Testwurzelelement");
createRoot(root).render(<MotionProvider><QueryClientProvider client={new QueryClient()}><SharedTooltipProvider><KeyLoopFixture /></SharedTooltipProvider></QueryClientProvider></MotionProvider>);
