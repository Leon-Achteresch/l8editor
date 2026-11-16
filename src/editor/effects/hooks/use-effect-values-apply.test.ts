import { act, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { engineCall } from "../../lib/engine";
import { useLibraryApply } from "./use-library-apply";
import type { LibraryApplyContext, LibraryEntry } from "../types/effect-library";

vi.mock("../../lib/engine", () => ({ engineCall: vi.fn() }));
afterEach(() => vi.resetAllMocks());
const entry:LibraryEntry={id:"/tmp/Soft.ecpreset",key:"values:soft",name:"Soft",category:"Eigene Startwerte",kind:"effectValues"};
const context:LibraryApplyContext={context:{comp:1,layer:2,time:0,frameRate:30,duration:5,start:0,stretch:100,busy:false,projectGeneration:1,execute:vi.fn().mockResolvedValue(true)},tree:null,onApplied:vi.fn()};
const destination={comp:1,layer:2,effect:null,name:null,revision:8};

it("appends values to the explicit current target even when the layer has animation",async()=>{
 vi.mocked(engineCall).mockResolvedValue(destination);
 const {result}=renderHook(()=>useLibraryApply(context));
 await act(()=>result.current.apply(entry));
 expect(context.context?.execute).toHaveBeenCalledExactlyOnceWith("anim.applyPreset",{comp:1,layers:[2],path:entry.id,effectValuesOnly:true,expectedRevision:8});
 expect(context.onApplied).toHaveBeenCalledWith(entry.key);
 expect(result.current.message).toContain("Soft hinzugefügt");
});
it.each(["project","selection","unmount"])("rejects stale context replies after %s changes",async(change)=>{
 let finish:(value:unknown)=>void=()=>{};
 vi.mocked(engineCall).mockImplementation(()=>new Promise(resolve=>{finish=resolve}));
 const {result,rerender,unmount}=renderHook((props:LibraryApplyContext)=>useLibraryApply(props),{initialProps:context});
 let action:Promise<void>;
 act(()=>{action=result.current.apply(entry)});
 if(change==="unmount") unmount(); else rerender({...context,context:context.context?{...context.context,projectGeneration:change==="project"?2:1,layer:change==="selection"?3:2}:null});
 await act(async()=>{finish(destination);await action});
 expect(context.context?.execute).not.toHaveBeenCalled(); expect(context.onApplied).not.toHaveBeenCalled();
});
it("blocks broken library entries, mismatched/malformed targets and failed execution",async()=>{
 const {result}=renderHook(()=>useLibraryApply(context));
 await act(()=>result.current.apply({...entry,error:"missing file"})); expect(engineCall).not.toHaveBeenCalled();
 vi.mocked(engineCall).mockResolvedValueOnce({...destination,layer:99}).mockResolvedValueOnce({}).mockResolvedValueOnce(destination);
 await act(()=>result.current.apply(entry)); expect(result.current.error).toContain("nicht mehr aktuell");
 await act(()=>result.current.apply(entry)); expect(context.context?.execute).not.toHaveBeenCalled();
 if (!context.context) throw new Error("Missing target");
 vi.mocked(context.context.execute).mockResolvedValueOnce(false);
 await act(()=>result.current.apply(entry)); expect(result.current.error).toContain("konnte nicht"); expect(context.onApplied).not.toHaveBeenCalled();
});
