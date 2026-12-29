import { afterEach,beforeEach,expect,it,vi } from "vitest";
import { mockIPC,clearMocks } from "@tauri-apps/api/mocks";
import { loopSourceSchema,loopPlanSchema,readLoopSource,readLoopPlan } from "./loop-setup";
import { syntheticLoopPlan } from "../test/plan";
import fixture from "../test/source.json";

beforeEach(()=>vi.stubGlobal("isTauri",true));afterEach(()=>{clearMocks();vi.unstubAllGlobals();});
it("uses the real engine transport for explicit native selection and preserves exact tick/property JSON tokens",async()=>{
  const ipc=vi.fn(()=>fixture);mockIPC(ipc);const source=await readLoopSource(fixture.target,[1,0]);
  expect(source.propertyJson).toBe(fixture.propertyJson);expect(ipc).toHaveBeenCalledExactlyOnceWith("l8engine_call",{command:"keys.loopSource",params:fixture.target});
  await expect(readLoopSource(fixture.target,[0,2])).rejects.toThrow("anderen Auswahl");
  await expect(readLoopSource({...fixture.target,prop:999},[0,1])).rejects.toThrow("anderen Auswahl");
});
it.each([
 {...fixture,selection:["0","0"]},{...fixture,keys:[...fixture.keys].reverse()},
 {...fixture,keys:fixture.keys.map(k=>({...k,layerTick:"not a tick"}))},
 {...fixture,keys:fixture.keys.map(k=>({...k,valueJson:"not JSON"}))},
 {...fixture,rangeEnd:fixture.rangeStart},{...fixture,expressionBefore:"foreign"},
])("rejects incomplete or inconsistent native range data %j",value=>expect(loopSourceSchema.safeParse(value).success).toBe(false));
it("binds complete source and normalized requested settings to the actual plan transport",async()=>{
  const source=loopSourceSchema.parse(fixture),plan=syntheticLoopPlan(source,4,-0.25);const ipc=vi.fn(()=>plan);mockIPC(ipc);
  expect(await readLoopPlan(source,4,-0.25)).toEqual(plan);
  expect(ipc).toHaveBeenCalledExactlyOnceWith("l8engine_call",{command:"keys.loopPlan",params:{target:source.target,periodSeconds:4,offsetSeconds:-0.25,expectedSource:source}});
  await expect(readLoopPlan(source,2,-0.25)).rejects.toThrow("anderen Auswahl");
  expect(loopPlanSchema.safeParse({...plan,config:{...plan.config,firstLayerTick:"1"}}).success).toBe(false);
  expect(loopPlanSchema.safeParse({...plan,changed:false}).success).toBe(false);
});
it("reports native string failures as actionable errors",async()=>{
  mockIPC(()=>{throw "Keyframe-Bereich veraltet. Neu öffnen.";});await expect(readLoopSource(fixture.target,[0,1])).rejects.toThrow("veraltet");
});
