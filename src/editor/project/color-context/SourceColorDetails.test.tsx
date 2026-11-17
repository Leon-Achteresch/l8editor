import { QueryClient,QueryClientProvider } from "@tanstack/react-query";
import { act,render,screen,waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach,expect,it,vi } from "vitest";
import { engineCall } from "../../lib/engine";
import { SourceColorDetails } from "./SourceColorDetails";
import { sourceContext } from "./test-data/source-context";
import type { SourceColorContextProps } from "./types/color-context";

vi.mock("../../lib/engine",()=>({engineCall:vi.fn()}));afterEach(()=>vi.resetAllMocks());
const props:SourceColorContextProps={item:{id:2,name:"Source A",type:"Video"},generation:1,revision:1};
function setup(){const client=new QueryClient({defaultOptions:{queries:{retry:false}}});const view=render(<QueryClientProvider client={client}><SourceColorDetails {...props}/></QueryClientProvider>);return {...view,client,show:(next:SourceColorContextProps)=>view.rerender(<QueryClientProvider client={client}><SourceColorDetails {...next}/></QueryClientProvider>)};}

it("reads only the explicit source and distinguishes configuration from the preview path",async()=>{
 vi.mocked(engineCall).mockResolvedValue(sourceContext);setup();
 expect(await screen.findByText("Nicht hinterlegt")).toBeTruthy();
 expect(engineCall).toHaveBeenCalledExactlyOnceWith("project.colorContext",{item:2});
 expect(screen.getByText(/Zusätzliche Viewer-Profilumrechnung/)).toBeTruthy();
 expect(screen.getByText(/keine Datei- oder Monitorprüfung/)).toBeTruthy();
});
it.each(["source","project","revision"])("never displays a late response for an older %s context",async(change)=>{
 let finish:(value:unknown)=>void=()=>{};const nextItem=change==="source"?{id:3,name:"Source B",type:"Video"}:props.item;vi.mocked(engineCall).mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve})).mockResolvedValue({...sourceContext,item:nextItem});
 const view=setup();expect(screen.getByRole("status")).toBeTruthy();
 const next={...props,item:nextItem,generation:change==="project"?2:1,revision:change==="revision"?2:1};
 view.show(next);await screen.findByText("Nicht hinterlegt");
 await act(async()=>{finish({...sourceContext,source:{...sourceContext.source,profile:{id:"rec709",label:"STALE SOURCE PROFILE"}}})});
 expect(screen.queryByText("STALE SOURCE PROFILE")).toBeNull();
});
it("refetches a same-ID project replacement without showing cached old project details",async()=>{
 vi.mocked(engineCall).mockResolvedValueOnce({...sourceContext,source:{...sourceContext.source,profile:{id:"p3",label:"OLD PROJECT"}}});const view=setup();await screen.findByText("OLD PROJECT");
 let finish:(value:unknown)=>void=()=>{};vi.mocked(engineCall).mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve}));
 view.show({...props,generation:2});expect(screen.queryByText("OLD PROJECT")).toBeNull();expect(screen.getByRole("status")).toBeTruthy();
 await act(async()=>finish(sourceContext));expect(await screen.findByText("Nicht hinterlegt")).toBeTruthy();
});
it("reports malformed/mismatched/native failures and retries through the existing query",async()=>{
 const user=userEvent.setup();vi.mocked(engineCall).mockResolvedValueOnce({}).mockResolvedValueOnce({...sourceContext,item:{...sourceContext.item,id:99}}).mockRejectedValueOnce(new Error("Quelle fehlt")).mockResolvedValueOnce(sourceContext);setup();
 expect(await screen.findByRole("alert")).toHaveProperty("textContent",expect.stringContaining("unvollständig"));
 await user.click(screen.getByRole("button",{name:"Erneut lesen"}));await waitFor(()=>expect(screen.getByRole("alert").textContent).toContain("nicht mehr aktuell"));
 await user.click(screen.getByRole("button",{name:"Erneut lesen"}));await waitFor(()=>expect(screen.getByRole("alert").textContent).toContain("Quelle fehlt"));
 await user.click(screen.getByRole("button",{name:"Erneut lesen"}));expect(await screen.findByText("Nicht hinterlegt")).toBeTruthy();
 expect(vi.mocked(engineCall).mock.calls.every(([command])=>command==="project.colorContext")).toBe(true);
});
