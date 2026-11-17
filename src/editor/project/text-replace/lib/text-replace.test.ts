import { beforeEach,afterEach,expect,it,vi } from "vitest";
import { mockIPC,clearMocks } from "@tauri-apps/api/mocks";
import { searchText,previewText,textSearchSchema,textReplacePlanSchema } from "./text-replace";
import fixture from "../test/search.json";

beforeEach(()=>{vi.stubGlobal("isTauri",true);});
afterEach(()=>{clearMocks();vi.unstubAllGlobals();});
it("uses the actual engine transport for explicit read-only search and preserves full style context",async()=>{
  const ipc=vi.fn(()=>fixture);mockIPC(ipc);
  const result=await searchText([1,10],"AA");
  expect(ipc).toHaveBeenCalledExactlyOnceWith("l8engine_call",{command:"text.searchContent",params:{comps:[1,10],needle:"AA"}});
  expect(result.targets[0]?.before.runs).toEqual(fixture.targets[0]?.before.runs);
  await expect(searchText([10,1],"AA")).rejects.toThrow("anderen Auswahl");
});
it.each([
 {...fixture,total:0},{...fixture,targets:[fixture.targets[0],fixture.targets[0]]},
 {...fixture,targets:[{...fixture.targets[0],hits:[{...fixture.targets[0]?.hits[0],start:2}]}]},
 {...fixture,unsupported:[{comp:1,layer:2,reason:"not enough"}]},
 {...fixture,limits:{...fixture.limits,matches:500}},
])("rejects inconsistent or incomplete native search data %j",value=>expect(textSearchSchema.safeParse(value).success).toBe(false));
it("binds the full original search, exact subset and literal replacement through the plan transport",async()=>{
  const search=textSearchSchema.parse(fixture); const target=search.targets[0];if(!target)throw new Error("fixture");
  const selected=[{comp:target.comp,layer:target.layer,prop:target.prop,start:0,end:2}];
  const plan={search,selected,replacement:"$1",changedTargets:1,changes:[{comp:target.comp,layer:target.layer,prop:target.prop,before:target.before,after:{...target.before,text:"$1🌿 AA"},matches:1}]};
  const ipc=vi.fn(()=>plan);mockIPC(ipc);
  expect(await previewText(search,selected,"$1")).toEqual(plan);
  expect(ipc).toHaveBeenCalledWith("l8engine_call",{command:"text.replacePlan",params:{comps:[1,10],needle:"AA",selected,replacement:"$1",expectedSearch:search}});
  await expect(previewText(search,selected,"other")).rejects.toThrow("anderen Auswahl");
  expect(textReplacePlanSchema.safeParse({...plan,changes:[{...plan.changes[0],after:{text:"wrong"}}]}).success).toBe(false);
  expect(textReplacePlanSchema.safeParse({...plan,selected:[...selected,...selected]}).success).toBe(false);
});
it("keeps native string errors actionable and does not silently accept partial plans",async()=>{
  mockIPC(()=>{throw "Suchübersicht veraltet. Erneut suchen.";});
  await expect(searchText([1],"AA")).rejects.toThrow("veraltet");
});
