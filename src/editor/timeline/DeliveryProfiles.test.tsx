import { act,fireEvent,render,screen,waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient,QueryClientProvider } from "@tanstack/react-query";
import { beforeEach,expect,it,vi } from "vitest";
import fixture from "./test/delivery-profile.json";
import { DeliveryProfileLibrary } from "./DeliveryProfileLibrary";
import { DeliveryProfiles } from "./DeliveryProfiles";
import { deliveryDataSchema } from "./lib/delivery-profiles";
import { DELIVERY_PROFILES_KEY,writeDeliveryProfiles } from "./lib/delivery-profile-storage";
import { engineCall } from "../lib/engine";

vi.mock("../lib/engine",()=>({engineCall:vi.fn()}));
const profile=deliveryDataSchema.parse(fixture);
const snapshot={item:4,revision:12,prefsRevision:2,profile,summaries:["H.264 · RGB","PNG · RGB"]};
beforeEach(()=>{localStorage.clear();vi.mocked(engineCall).mockReset().mockResolvedValue(snapshot);});
function setup(revision=1){
 const client=new QueryClient({defaultOptions:{queries:{retry:false}}});const run=vi.fn().mockResolvedValue(true);
 const view=render(<QueryClientProvider client={client}><DeliveryProfileLibrary target={{id:4,name:"Title"}} revision={revision} disabled={false} run={run}/></QueryClientProvider>);
 return {...view,client,run,change:(nextRevision:number)=>view.rerender(<QueryClientProvider client={client}><DeliveryProfileLibrary key={nextRevision} target={{id:4,name:"Next project"}} revision={nextRevision} disabled={false} run={run}/></QueryClientProvider>)};
}
async function chooseSaved(){const user=userEvent.setup();await user.click(screen.getByRole("combobox",{name:"Lieferprofil"}));await user.click(screen.getByRole("option",{name:"Review"}));return user;}

it("captures existing modules, persists a local named set and only applies after explicit confirmation",async()=>{
 const view=setup();const user=userEvent.setup();await screen.findByText("1. H.264 · RGB");
 await user.type(screen.getByRole("textbox",{name:"Name des Lieferprofils"}),"Review");await user.click(screen.getByRole("button",{name:"Lokal speichern"}));
 const button=await screen.findByRole("button",{name:"Formatset anhängen (2)"});expect(button.hasAttribute("disabled")).toBe(true);expect(view.run).not.toHaveBeenCalled();
 expect(localStorage.getItem(DELIVERY_PROFILES_KEY)).toContain('"name":"Review"');expect(localStorage.getItem(DELIVERY_PROFILES_KEY)).not.toContain('"output"');
 await user.click(screen.getByRole("checkbox",{name:"Zusätzliche Ausgaben an diesen Auftrag anhängen"}));await user.click(button);
 expect(view.run).toHaveBeenCalledExactlyOnceWith("renderQueue.applyDeliveryProfile",{item:4,expectedRevision:12,expectedPrefsRevision:2,profile,confirmAppend:true});view.client.clear();
});
it("reloads saved options in another project and clears the previous confirmation",async()=>{
 writeDeliveryProfiles([{name:"Review",data:profile}]);const view=setup();const user=await chooseSaved();
 await user.click(await screen.findByRole("checkbox",{name:"Zusätzliche Ausgaben an diesen Auftrag anhängen"}));
 view.change(2);await screen.findByRole("textbox",{name:"Name des Lieferprofils"});
 expect(screen.queryByRole("checkbox",{name:/Zusätzliche/})).toBeNull();
 await chooseSaved();expect((await screen.findByRole("button",{name:"Formatset anhängen (2)"})).hasAttribute("disabled")).toBe(true);
 expect(view.run).not.toHaveBeenCalled();view.client.clear();
});
it("does not overwrite damaged local data or silently repair it",async()=>{
 localStorage.setItem(DELIVERY_PROFILES_KEY,"{bad");const view=setup();
 expect((await screen.findByRole("alert")).textContent).toContain("erhalten");expect(engineCall).not.toHaveBeenCalled();
 expect(localStorage.getItem(DELIVERY_PROFILES_KEY)).toBe("{bad");view.client.clear();
});
it("keeps invalid native options unavailable and ignores late replies after project replacement",async()=>{
 writeDeliveryProfiles([{name:"Review",data:profile}]);let finish:(value:unknown)=>void=()=>{};
 vi.mocked(engineCall).mockImplementation(()=>new Promise(resolve=>{finish=resolve;}));
 const view=setup();await chooseSaved();view.change(2);
 await act(async()=>{finish({...snapshot,item:999});});
 await waitFor(()=>expect(screen.getByRole("alert").textContent).toContain("aktuell"));
 expect(screen.queryByRole("button",{name:/Formatset anhängen/})).toBeNull();expect(view.run).not.toHaveBeenCalled();view.client.clear();
});
it("refreshes a changed local library without applying stale selected content",async()=>{
 writeDeliveryProfiles([{name:"Review",data:profile}]);const view=setup();await chooseSaved();await screen.findByRole("checkbox",{name:/Zusätzliche/});
 act(()=>{localStorage.setItem(DELIVERY_PROFILES_KEY,"{bad");window.dispatchEvent(new StorageEvent("storage",{key:DELIVERY_PROFILES_KEY}));});
 expect(screen.queryByRole("checkbox",{name:/Zusätzliche/})).toBeNull();expect(view.run).not.toHaveBeenCalled();view.client.clear();
});
it("requires one explicit queue target and loads nothing while the library is closed",async()=>{
 const client=new QueryClient();const run=vi.fn();const view=render(<QueryClientProvider client={client}><DeliveryProfiles target={undefined} revision={1} disabled={false} run={run}/></QueryClientProvider>);
 expect(engineCall).not.toHaveBeenCalled();fireEvent.click(screen.getByText("Lokale Lieferprofile"));expect(screen.getByText("Genau einen Renderauftrag auswählen.")).toBeTruthy();
 expect(engineCall).not.toHaveBeenCalled();view.unmount();client.clear();
});

it("inspects a selected target only while the library is open",async()=>{
 const client=new QueryClient();const content=(revision:number)=><QueryClientProvider client={client}><DeliveryProfiles target={{id:4,name:"Title"}} revision={revision} disabled={false} run={vi.fn()}/></QueryClientProvider>;
 const view=render(content(1));expect(engineCall).not.toHaveBeenCalled();
 fireEvent.click(screen.getByText("Lokale Lieferprofile"));await screen.findByText("1. H.264 · RGB");expect(engineCall).toHaveBeenCalledOnce();
 fireEvent.click(screen.getByText("Lokale Lieferprofile"));view.rerender(content(2));
 expect(engineCall).toHaveBeenCalledOnce();view.unmount();client.clear();
});

it("ignores a previous project's late result even when target IDs are reused",async()=>{
 let oldFinish:(value:unknown)=>void=()=>{};
 vi.mocked(engineCall).mockImplementationOnce(()=>new Promise(resolve=>{oldFinish=resolve;})).mockResolvedValue({...snapshot,summaries:["New H.264","New PNG"]});
 const view=setup();await waitFor(()=>expect(engineCall).toHaveBeenCalledOnce());view.change(2);
 await screen.findByText("1. New H.264");
 await act(async()=>{oldFinish({...snapshot,summaries:["Old H.264","Old PNG"]});});
 expect(screen.queryByText("1. Old H.264")).toBeNull();expect(screen.getByText("1. New H.264")).toBeTruthy();expect(view.run).not.toHaveBeenCalled();view.client.clear();
});

it("explains an externally removed profile and does not apply cached options",async()=>{
 writeDeliveryProfiles([{name:"Review",data:profile}]);const view=setup();await chooseSaved();await screen.findByRole("checkbox",{name:/Zusätzliche/});
 act(()=>{writeDeliveryProfiles([]);window.dispatchEvent(new StorageEvent("storage",{key:DELIVERY_PROFILES_KEY}));});
 expect(screen.getByRole("alert").textContent).toContain("nicht mehr vorhanden");
 expect(screen.queryByRole("checkbox",{name:/Zusätzliche/})).toBeNull();expect(view.run).not.toHaveBeenCalled();view.client.clear();
});
