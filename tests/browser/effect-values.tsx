import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { EffectsPanel } from "../../src/editor/effects/EffectsPanel";
import { PropertyGroup } from "../../src/editor/inspector/PropertyGroup";
import { MotionProvider } from "../../src/providers/motion-provider";
import { SharedTooltipProvider } from "../../src/components/interaction/SharedTooltipProvider";
import type { PropertyContext } from "../../src/editor/inspector/types/properties";
import "../../src/App.css";
import "../../src/editor/workspace.css";

const client = new QueryClient();
client.setQueryData(["engine", "motionPresets"], [], {updatedAt:Date.now()+3_600_000});
client.setQueryData(["engine", "effects"], [{ id:"ec.control.slider",name:"Slider Control",category:"Expression Controls" }]);
client.setQueryData(["engine", "effectValues"], [
  {path:"/synthetic/Effect presets/Soft start.ecpreset",name:"Soft start"},
  {path:"/synthetic/Effect presets/Missing.ecpreset",name:"Missing",error:"Die Presetdatei konnte nicht gelesen werden."},
], {updatedAt:Date.now()+3_600_000});
const context:PropertyContext={comp:1,layer:2,layerName:"Hero title",projectGeneration:1,time:2,frameRate:30,duration:5,start:0,stretch:100,busy:false,execute:async()=>true};
const root=document.getElementById("root");
if (!root) throw new Error("Fehlendes Testwurzelelement");
createRoot(root).render(<MotionProvider><QueryClientProvider client={client}><SharedTooltipProvider><main className="editor studio-editor" style={{padding:16}}>
  <h1>l8editor · Effektstartwerte</h1><p>Synthetische UI-Testdaten · keine Datei- oder Projektänderung</p>
  <div style={{width:320,maxWidth:"100%",marginTop:24}}>
    <PropertyGroup expanded group={{uid:4,path:"effects",name:"Effects",children:[{uid:9,path:"effects/#1",name:"Slider Control",children:[{uid:10,path:"effects/#1/slider",name:"Slider",type:"scalar",value:20,keys:[]}]}]}} context={context}/>
    <div style={{height:620,marginTop:16}}><EffectsPanel context={context}/></div>
  </div>
</main></SharedTooltipProvider></QueryClientProvider></MotionProvider>);
