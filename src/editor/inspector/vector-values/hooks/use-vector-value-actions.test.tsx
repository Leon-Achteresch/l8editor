import { act, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { engineCall } from "../../../lib/engine";
import { VectorValueProvider } from "../VectorValueProvider";
import { useVectorValueActions } from "./use-vector-value-actions";
import type { VectorValueActionsProps } from "../types/vector-values";

vi.mock("../../../lib/engine",()=>({engineCall:vi.fn()}));
afterEach(()=>vi.resetAllMocks());
const props:VectorValueActionsProps={property:{uid:11,path:"transform/position",name:"Position",type:"vec3",value:[1,2,3],keys:[]},context:{comp:1,layer:2,projectGeneration:1,time:1,frameRate:30,duration:5,start:0,stretch:100,busy:false,execute:vi.fn().mockResolvedValue(true)},dirty:false};
const source={revision:7,comp:1,layer:2,uid:11,path:"transform/position",name:"Position",type:"vec3",value:[10,20,30],time:1,animated:true,keyTime:null,keyMuted:false,hasExpression:true};
function setup(){return renderHook(useVectorValueActions,{initialProps:props,wrapper:VectorValueProvider})}

it("copies a native pre-expression snapshot and explicitly pastes only its values to the current target",async()=>{
 vi.mocked(engineCall).mockResolvedValueOnce(source).mockResolvedValueOnce({...source,revision:8,layer:3,uid:12,value:[50,60,70],animated:true,keyTime:0.5});
 const {result,rerender}=setup();await act(()=>result.current.run("copy"));
 expect(engineCall).toHaveBeenNthCalledWith(1,"prop.get",{comp:1,layer:2,prop:11,time:1,timeBase:"comp",vectorValueOnly:true});
 expect(props.context.execute).not.toHaveBeenCalled();expect(result.current.snapshot?.value).toEqual([10,20,30]);
 rerender({...props,property:{...props.property,uid:12,value:[50,60,70]},context:{...props.context,layer:3}});
 await act(()=>result.current.run("paste"));
 expect(props.context.execute).toHaveBeenCalledExactlyOnceWith("prop.set",{comp:1,layer:3,prop:12,time:1,timeBase:"comp",vectorValueOnly:true,expectedRevision:8,value:[10,20,30]});
 expect(result.current.feedback?.message).toContain("Expression");
});
it.each(["layer","property","time","project","dirty","unmount"])("ignores pending reads after %s changes",async(change)=>{
 let finish:(value:unknown)=>void=()=>{};vi.mocked(engineCall).mockImplementation(()=>new Promise(resolve=>{finish=resolve}));
 const {result,rerender,unmount}=setup();let action:Promise<void>;
 act(()=>{action=result.current.run("copy")});
 if(change==="unmount")unmount();else rerender({...props,dirty:change==="dirty",property:{...props.property,uid:change==="property"?99:11},context:{...props.context,layer:change==="layer"?3:2,time:change==="time"?2:1,projectGeneration:change==="project"?2:1}});
 await act(async()=>{finish(source);await action});expect(result.current.snapshot).toBeNull();expect(props.context.execute).not.toHaveBeenCalled();
});
it("blocks incompatible dimensions, dirty drafts, a missing target key and malformed native values",async()=>{
 const {result,rerender}=setup();vi.mocked(engineCall).mockResolvedValueOnce(source);
 await act(()=>result.current.run("copy"));
 rerender({...props,dirty:true});await act(()=>result.current.run("paste"));expect(engineCall).toHaveBeenCalledTimes(1);
 rerender({...props,property:{...props.property,type:"vec2",value:[1,2]}});await act(()=>result.current.run("paste"));expect(engineCall).toHaveBeenCalledTimes(1);
 rerender(props);vi.mocked(engineCall).mockResolvedValueOnce(source);
 await act(()=>result.current.run("paste"));
 expect(props.context.execute).not.toHaveBeenCalled();expect(result.current.feedback?.message).toContain("vorhandenen Key");
 vi.mocked(engineCall).mockResolvedValueOnce({...source,value:[1,2]});await act(()=>result.current.run("copy"));expect(result.current.feedback?.error).toBe(true);
});
it("abandons stale target reads and reports execution errors without changing the snapshot",async()=>{
 const {result,rerender}=setup();vi.mocked(engineCall).mockResolvedValueOnce(source);await act(()=>result.current.run("copy"));
 let finish:(value:unknown)=>void=()=>{};vi.mocked(engineCall).mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve}));let action:Promise<void>;
 act(()=>{action=result.current.run("paste")});rerender({...props,context:{...props.context,layer:3}});
 await act(async()=>{finish({...source,keyTime:1});await action});expect(props.context.execute).not.toHaveBeenCalled();
 rerender(props);vi.mocked(engineCall).mockResolvedValueOnce({...source,keyTime:1});vi.mocked(props.context.execute).mockRejectedValueOnce(new Error("stale revision"));
 await act(()=>result.current.run("paste"));expect(result.current.feedback?.message).toBe("stale revision");expect(result.current.snapshot?.value).toEqual([10,20,30]);
});

it("rejects wrong dimensions, malformed/mismatched native replies and reports failed execution",async()=>{
 const {result}=setup();
 vi.mocked(engineCall).mockResolvedValueOnce({...source,value:[1,2]}).mockResolvedValueOnce({...source,uid:99}).mockResolvedValueOnce(source);
 await act(()=>result.current.run("copy"));expect(result.current.snapshot).toBeNull();expect(result.current.feedback?.error).toBe(true);
 await act(()=>result.current.run("copy"));expect(result.current.feedback?.message).toContain("nicht mehr aktuell");
 await act(()=>result.current.run("copy"));
 vi.mocked(engineCall).mockResolvedValueOnce({...source,animated:true,keyTime:null});await act(()=>result.current.run("paste"));
 expect(result.current.feedback?.message).toContain("vorhandenen Key");expect(props.context.execute).not.toHaveBeenCalled();
 vi.mocked(engineCall).mockResolvedValueOnce({...source,animated:false});vi.mocked(props.context.execute).mockResolvedValueOnce(false);
 await act(()=>result.current.run("paste"));expect(result.current.feedback?.message).toContain("konnten nicht");
});
it("keeps clipboard values as an intentional snapshot after source edits and blocks incompatible targets",async()=>{
 vi.mocked(engineCall).mockResolvedValueOnce(source);const {result,rerender}=setup();await act(()=>result.current.run("copy"));
 rerender({...props,property:{...props.property,value:[100,200,300]}});expect(result.current.snapshot?.value).toEqual([10,20,30]);
 rerender({...props,property:{...props.property,type:"vec2",value:[100,200]}});expect(result.current.compatible).toBe(false);
 await act(()=>result.current.run("paste"));expect(engineCall).toHaveBeenCalledTimes(1);expect(props.context.execute).not.toHaveBeenCalled();
});

it("keeps successful feedback when the command itself refreshes the target property value",async()=>{
 vi.mocked(engineCall).mockResolvedValueOnce(source).mockResolvedValueOnce({...source,animated:false});
 const {result,rerender}=setup();await act(()=>result.current.run("copy"));
 const execute=vi.fn(async()=>{rerender({...props,property:{...props.property,value:[10,20,30]},context:{...props.context,execute}});return true});
 rerender({...props,context:{...props.context,execute}});
 await act(()=>result.current.run("paste"));expect(result.current.feedback?.message).toContain("Nur Werte eingesetzt");
});
