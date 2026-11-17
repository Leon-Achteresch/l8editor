import { QueryClient,QueryClientProvider } from "@tanstack/react-query";
import { render,screen,waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect,it,vi } from "vitest";
import { ProjectWorkspace } from "../ProjectWorkspace";
import { engineCall } from "../../lib/engine";

vi.mock("../../lib/engine",()=>({engineCall:vi.fn()}));
it("loads lazily in the existing source preview, follows selection and never runs an edit command",async()=>{
 const user=userEvent.setup();
 const project={path:null,dirty:false,time:0,selectedLayers:[],items:[{id:2,name:"Source A",type:"Video"},{id:3,name:"Source B",type:"Video"}]};
 vi.mocked(engineCall).mockImplementation(async(command,params)=>{
  if(command==="l8.thumbnail")return null;
  const item=project.items.find(item=>item.id===params?.item);if(!item)throw new Error("missing source");
  return {revision:8,prefsRevision:0,item,source:{scope:"original",profile:{id:"p3",label:item.id===2?"PROFILE A":"PROFILE B"},originalProfile:null,inputProfile:null,linearLight:false,preserveRgb:false,proxyPresent:false},project:{engine:"adobe",workingSpace:null,workingLinear:false,blendLinear:false,outputSpace:{id:"srgb",label:"sRGB"},workingGamma:2.2},viewer:{displayColorManagement:true,displayConfigured:"srgb",displayRecognized:true,displayResolved:{id:"srgb",label:"sRGB"},simulation:"None",simulationPreserveRgb:false}};
 });
 const execute=vi.fn();const client=new QueryClient({defaultOptions:{queries:{retry:false}}});
 render(<QueryClientProvider client={client}><ProjectWorkspace project={project} active busy={false} execute={execute} generation={1} revision={1}/></QueryClientProvider>);
 expect(vi.mocked(engineCall).mock.calls.filter(([command])=>command==="project.colorContext")).toHaveLength(0);
 await user.click(screen.getByRole("button",{name:"Farbkontext"}));expect(await screen.findByText("PROFILE A")).toBeTruthy();
 await user.click(screen.getByRole("button",{name:"Source B"}));expect(await screen.findByText("PROFILE B")).toBeTruthy();expect(screen.queryByText("PROFILE A")).toBeNull();
 await waitFor(()=>expect(engineCall).toHaveBeenCalledWith("project.colorContext",{item:3}));
 expect(execute).not.toHaveBeenCalled();expect(vi.mocked(engineCall).mock.calls.every(([command])=>["project.colorContext","l8.thumbnail"].includes(command))).toBe(true);
});
