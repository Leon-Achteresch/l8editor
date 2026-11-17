import { beforeEach,expect,it,vi } from "vitest";
import fixture from "../test/delivery-profile.json";
import { deliveryDataSchema,deliveryLibrarySchema } from "./delivery-profiles";
import { DELIVERY_PROFILES_KEY,readDeliveryProfiles,writeDeliveryProfiles } from "./delivery-profile-storage";

const data=deliveryDataSchema.parse(fixture);
beforeEach(()=>{localStorage.clear();vi.restoreAllMocks();});
it("keeps a named option set locally with no source path or target guard",()=>{
 expect(readDeliveryProfiles()).toEqual({profiles:[],problem:null});
 writeDeliveryProfiles([{name:"Review",data}]);
 expect(readDeliveryProfiles()).toEqual({profiles:[{name:"Review",data}],problem:null});
 expect(localStorage.getItem(DELIVERY_PROFILES_KEY)).not.toMatch(/destination_root|"output"/);
});
it.each(["{bad",JSON.stringify({version:0,profiles:[]}),JSON.stringify({version:1,profiles:[{name:"old",data:{...fixture,modules:[{output:"/old.mp4"}]}}]})])("preserves corrupt and old raw storage %#",raw=>{
 localStorage.setItem(DELIVERY_PROFILES_KEY,raw);expect(readDeliveryProfiles().problem).toBeTruthy();expect(localStorage.getItem(DELIVERY_PROFILES_KEY)).toBe(raw);
});
it("rejects duplicate/invalid names, versions and library limits before writing",()=>{
 writeDeliveryProfiles([{name:"Keep",data}]);const before=localStorage.getItem(DELIVERY_PROFILES_KEY);
 for(const profiles of [[{name:" ",data}],[{name:"../bad",data}],[{name:"A",data},{name:"a",data}],Array.from({length:21},(_,index)=>({name:String(index),data}))])expect(()=>writeDeliveryProfiles(profiles)).toThrow();
 expect(localStorage.getItem(DELIVERY_PROFILES_KEY)).toBe(before);
 expect(deliveryLibrarySchema.safeParse({version:1,profiles:[{name:"new",data:{version:2,modules:fixture.modules}}]}).success).toBe(false);
});
it("surfaces read/quota failures while retaining the previous value",()=>{
 writeDeliveryProfiles([{name:"Keep",data}]);const before=localStorage.getItem(DELIVERY_PROFILES_KEY);
 vi.spyOn(Storage.prototype,"setItem").mockImplementation(()=>{throw new Error("quota");});
 expect(()=>writeDeliveryProfiles([{name:"Next",data}])).toThrow("quota");expect(localStorage.getItem(DELIVERY_PROFILES_KEY)).toBe(before);
 vi.spyOn(Storage.prototype,"getItem").mockImplementation(()=>{throw new Error("read");});expect(readDeliveryProfiles().problem).toBeTruthy();
});
