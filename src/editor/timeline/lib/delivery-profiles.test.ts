import { beforeEach,expect,it,vi } from "vitest";
import fixture from "../test/delivery-profile.json";
import { deliveryDataSchema,inspectDeliveryProfile } from "./delivery-profiles";
import { engineCall } from "../../lib/engine";

vi.mock("../../lib/engine",()=>({engineCall:vi.fn()}));
const profile=deliveryDataSchema.parse(fixture);
const response={item:4,revision:3,prefsRevision:2,profile,summaries:["H.264 · RGB","PNG · RGB"]};
beforeEach(()=>{vi.mocked(engineCall).mockReset();});
it("validates complete native options and permits equivalent JSON key order",async()=>{
 const reordered={...profile,modules:profile.modules.map(module=>Object.fromEntries(Object.entries(module).reverse()))};
 vi.mocked(engineCall).mockResolvedValue(response);
 expect(await inspectDeliveryProfile(4,reordered)).toEqual(response);
 expect(engineCall).toHaveBeenCalledExactlyOnceWith("renderQueue.deliveryProfile",{item:4,profile:reordered});
});
it.each([null,{...response,item:5},{...response,prefsRevision:undefined},{...response,summaries:[]},{...response,profile:{version:2,modules:fixture.modules}},{...response,profile:{version:1,modules:[{format:"H264",output:"/old/source.mp4"}]}}])("rejects incomplete, old and project-bound native responses %#",async raw=>{
 vi.mocked(engineCall).mockResolvedValue(raw);await expect(inspectDeliveryProfile(4)).rejects.toThrow();
});
it.each(["Native Optionen ungültig.",null,""])("shows native and unknown errors as readable failures %#",async cause=>{
 vi.mocked(engineCall).mockRejectedValue(cause);await expect(inspectDeliveryProfile(4)).rejects.toThrow(typeof cause==="string"&&cause?cause:"konnte nicht geprüft");
});
it("rejects a response for different option values",async()=>{
 vi.mocked(engineCall).mockResolvedValue({...response,profile:{...profile,modules:profile.modules.map(module=>({...module,quality:44}))}});
 await expect(inspectDeliveryProfile(4,profile)).rejects.toThrow("aktuell");
});
