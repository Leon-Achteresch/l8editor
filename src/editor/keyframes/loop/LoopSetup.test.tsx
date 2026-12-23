import { act,fireEvent,render,screen,waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient,QueryClientProvider } from "@tanstack/react-query";
import { beforeEach,expect,it,vi } from "vitest";
import { z } from "zod";
import { engineCall } from "../../lib/engine";
import { LoopSetup } from "./LoopSetup";
import { loopSourceSchema } from "./lib/loop-setup";
import { syntheticLoopPlan } from "./test/plan";
import fixture from "./test/source.json";
import type { PropertyContext,PropertyValue } from "../../inspector/types/properties";

vi.mock("../../lib/engine",()=>({engineCall:vi.fn()}));
const execute=vi.fn();
const context:PropertyContext={projectGeneration:1,revision:14,comp:1,layer:2,time:2,frameRate:25,duration:10,start:2,stretch:200,busy:false,execute,selectedKeys:[0,1].map(time=>({layer:2,prop:3,time}))};
const property:PropertyValue={uid:3,path:"transform/rotation",name:"Rotation",type:"scalar",value:0,keys:fixture.keys.map(k=>({time:k.layerSeconds,value:0,in:"Linear",out:"Linear"}))};
function view(changes:Partial<PropertyContext>={},next=property){return <QueryClientProvider client={new QueryClient()}><LoopSetup property={next} context={{...context,...changes}} /></QueryClientProvider>;}
beforeEach(()=>{
 execute.mockReset().mockResolvedValue(true);vi.mocked(engineCall).mockReset().mockImplementation(async(command,params)=>{
  if(command==="keys.loopSource")return fixture;
  const r=z.object({periodSeconds:z.number(),offsetSeconds:z.number(),expectedSource:loopSourceSchema}).passthrough().parse(params);
  return syntheticLoopPlan(r.expectedSource,r.periodSeconds,r.offsetSeconds);
 });
});
async function open(){const user=userEvent.setup();await user.click(screen.getByRole("button",{name:"Loop einrichten …"}));await screen.findByRole("spinbutton",{name:"Loopperiode in Sekunden"});return user;}
async function preview(){const user=await open();await user.clear(screen.getByRole("spinbutton",{name:"Loopperiode in Sekunden"}));await user.type(screen.getByRole("spinbutton",{name:"Loopperiode in Sekunden"}),"4");await user.clear(screen.getByRole("spinbutton",{name:"Loopversatz in Sekunden"}));await user.type(screen.getByRole("spinbutton",{name:"Loopversatz in Sekunden"}),"-0.25");await user.click(screen.getByRole("button",{name:"Loop prüfen"}));await screen.findByRole("region",{name:"Loopvorschau"});return user;}
it("shows explicit range and time mapping before one separately confirmed atomic action",async()=>{
 render(view());const user=await preview();expect(execute).not.toHaveBeenCalled();expect(screen.getByRole("button",{name:"Loop anwenden"})).toHaveProperty("disabled",true);
 await user.click(screen.getByRole("checkbox",{name:"Gezeigte Loop-Expression übernehmen"}));await user.dblClick(screen.getByRole("button",{name:"Loop anwenden"}));
 expect(execute).toHaveBeenCalledTimes(1);expect(execute.mock.calls[0]).toMatchObject(["keys.setupLoop",{target:fixture.target,periodSeconds:4,offsetSeconds:-0.25,confirmLoop:true,expectedPlan:{source:loopSourceSchema.parse(fixture)}}]);
 await waitFor(()=>expect(screen.queryByRole("dialog")).toBeNull());
});
it("withdraws plan and consent after either time field changes and refuses invalid periods",async()=>{
 render(view());const user=await preview();await user.click(screen.getByRole("checkbox",{name:"Gezeigte Loop-Expression übernehmen"}));
 await user.clear(screen.getByRole("spinbutton",{name:"Loopperiode in Sekunden"}));expect(screen.queryByRole("region",{name:"Loopvorschau"})).toBeNull();expect(screen.getByRole("button",{name:"Loop prüfen"})).toHaveProperty("disabled",true);
 fireEvent.change(screen.getByRole("spinbutton",{name:"Loopperiode in Sekunden"}),{target:{value:"0"}});expect(screen.getByRole("button",{name:"Loop prüfen"})).toHaveProperty("disabled",true);
 fireEvent.change(screen.getByRole("spinbutton",{name:"Loopperiode in Sekunden"}),{target:{value:"2"}});await user.click(screen.getByRole("button",{name:"Loop prüfen"}));await screen.findByRole("region",{name:"Loopvorschau"});
 expect(screen.getByRole("checkbox",{name:"Gezeigte Loop-Expression übernehmen"}).getAttribute("aria-checked")).toBe("false");
 await user.type(screen.getByRole("spinbutton",{name:"Loopversatz in Sekunden"}),"1");expect(screen.queryByRole("region",{name:"Loopvorschau"})).toBeNull();expect(execute).not.toHaveBeenCalled();
});
it("exposes native source error/retry, plan/apply errors and cancellation without mutation",async()=>{
 vi.mocked(engineCall).mockRejectedValueOnce("Vorhandene fremde Expression wird nicht überschrieben.");render(view());const user=userEvent.setup();await user.click(screen.getByRole("button",{name:"Loop einrichten …"}));
 expect((await screen.findByRole("alert")).textContent).toContain("fremde Expression");await user.click(screen.getByRole("button",{name:"Erneut prüfen"}));await screen.findByRole("spinbutton",{name:"Loopperiode in Sekunden"});
 vi.mocked(engineCall).mockRejectedValueOnce("Keyframe-Bereich veraltet.");await user.click(screen.getByRole("button",{name:"Loop prüfen"}));expect((await screen.findByRole("alert")).textContent).toContain("veraltet");
 await user.click(screen.getByRole("button",{name:"Loop prüfen"}));await screen.findByRole("region",{name:"Loopvorschau"});execute.mockResolvedValueOnce(false);
 await user.click(screen.getByRole("checkbox",{name:"Gezeigte Loop-Expression übernehmen"}));await user.click(screen.getByRole("button",{name:"Loop anwenden"}));expect((await screen.findByRole("alert")).textContent).toContain("nicht übernommen");
 expect(screen.queryByRole("region",{name:"Loopvorschau"})).toBeNull();await user.keyboard("{Escape}");await waitFor(()=>expect(screen.queryByRole("dialog")).toBeNull());expect(execute).toHaveBeenCalledTimes(1);
});
it.each(["project","revision","comp","layer","property","selection"])("discards old plan and consent after %s changes",async(change)=>{
 const {rerender}=render(view());await preview();const next:Partial<PropertyContext>={};let prop=property;
 if(change==="project")next.projectGeneration=2;if(change==="revision")next.revision=15;if(change==="comp")next.comp=9;if(change==="layer")next.layer=9;if(change==="property")prop={...property,uid:9};if(change==="selection")next.selectedKeys=[];
 rerender(view(next,prop));await waitFor(()=>expect(screen.queryByRole("dialog")).toBeNull());expect(execute).not.toHaveBeenCalled();
});
it("ignores late source replies and blocks busy/unsupported/mixed selections and pending Inspector values",async()=>{
 const {rerender}=render(view({busy:true}));expect(screen.getByRole("button",{name:"Loop einrichten …"})).toHaveProperty("disabled",true);
 rerender(view({selectedKeys:[{layer:2,prop:3,time:0},{layer:9,prop:3,time:1}]}));expect(screen.getByRole("button",{name:"Loop einrichten …"})).toHaveProperty("disabled",true);
 rerender(view({}, {...property,path:"timeRemap"}));expect(screen.getByText(/Geht nur bei Position/)).toBeTruthy();rerender(view());
 let resolve:(value:unknown)=>void=()=>{};vi.mocked(engineCall).mockImplementationOnce(()=>new Promise(r=>{resolve=r;}));const user=userEvent.setup();await user.click(screen.getByRole("button",{name:"Loop einrichten …"}));rerender(view({projectGeneration:2}));await act(async()=>resolve(fixture));await waitFor(()=>expect(screen.queryByRole("dialog")).toBeNull());
 const editor=document.createElement("div");editor.className="editor";editor.innerHTML='<form data-editor-draft-dirty="true"></form>';document.body.append(editor);
 try{await user.click(screen.getByRole("button",{name:"Loop einrichten …"}));expect((await screen.findByRole("alert")).textContent).toContain("Offene Eingabe zuerst");expect(execute).not.toHaveBeenCalled();}finally{editor.remove();}
});
it("reports a no-op without Apply and locks closing/duplicate actions during an outstanding Apply",async()=>{
 const original=loopSourceSchema.parse(fixture),same=syntheticLoopPlan(original,2,0);const source={...original,expressionBefore:same.expression,previousSettings:same.settings};
 vi.mocked(engineCall).mockResolvedValueOnce(source);render(view());const user=await open();await user.click(screen.getByRole("button",{name:"Loop prüfen"}));await screen.findByText("Keine Änderung.");expect(screen.queryByRole("button",{name:"Loop anwenden"})).toBeNull();
 await user.clear(screen.getByRole("spinbutton",{name:"Loopperiode in Sekunden"}));await user.type(screen.getByRole("spinbutton",{name:"Loopperiode in Sekunden"}),"4");await user.click(screen.getByRole("button",{name:"Loop prüfen"}));await screen.findByRole("region",{name:"Loopvorschau"});
 let finish:(value:boolean)=>void=()=>{};execute.mockImplementationOnce(()=>new Promise(r=>{finish=r;}));await user.click(screen.getByRole("checkbox",{name:"Gezeigte Loop-Expression übernehmen"}));await user.click(screen.getByRole("button",{name:"Loop anwenden"}));
 await user.keyboard("{Escape}");expect(screen.getByRole("dialog")).toBeTruthy();expect(screen.queryByRole("button",{name:"Schließen"})).toBeNull();expect(screen.getByRole("spinbutton",{name:"Loopperiode in Sekunden"})).toHaveProperty("disabled",true);
 await act(async()=>finish(true));await waitFor(()=>expect(screen.queryByRole("dialog")).toBeNull());expect(execute).toHaveBeenCalledTimes(1);
});

it("ignores an unmounted late plan or Apply completion after the project context is replaced",async()=>{
 const {rerender}=render(view());const user=await open();let reply:(value:unknown)=>void=()=>{};
 vi.mocked(engineCall).mockImplementationOnce(()=>new Promise(r=>{reply=r;}));await user.click(screen.getByRole("button",{name:"Loop prüfen"}));await user.keyboard("{Escape}");await waitFor(()=>expect(screen.queryByRole("dialog")).toBeNull());
 await act(async()=>reply(syntheticLoopPlan(loopSourceSchema.parse(fixture))));
 await user.click(screen.getByRole("button",{name:"Loop einrichten …"}));await screen.findByRole("spinbutton",{name:"Loopperiode in Sekunden"});expect(screen.queryByRole("region",{name:"Loopvorschau"})).toBeNull();
 await user.click(screen.getByRole("button",{name:"Loop prüfen"}));await screen.findByRole("region",{name:"Loopvorschau"});let finish:(value:boolean)=>void=()=>{};execute.mockImplementationOnce(()=>new Promise(r=>{finish=r;}));
 await user.click(screen.getByRole("checkbox",{name:"Gezeigte Loop-Expression übernehmen"}));await user.click(screen.getByRole("button",{name:"Loop anwenden"}));rerender(view({projectGeneration:2}));await waitFor(()=>expect(screen.queryByRole("dialog")).toBeNull());
 await user.click(screen.getByRole("button",{name:"Loop einrichten …"}));await screen.findByRole("spinbutton",{name:"Loopperiode in Sekunden"});await act(async()=>finish(true));expect(screen.getByRole("dialog")).toBeTruthy();expect(screen.getByRole("button",{name:"Schließen"})).toBeTruthy();expect(screen.queryByRole("region",{name:"Loopvorschau"})).toBeNull();
});

it("does not reopen automatically when the earlier key selection is restored",async()=>{
 const {rerender}=render(view());await preview();rerender(view({selectedKeys:[]}));await waitFor(()=>expect(screen.queryByRole("dialog")).toBeNull());
 rerender(view());expect(screen.queryByRole("dialog")).toBeNull();expect(execute).not.toHaveBeenCalled();
});
