import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { expect, it, vi } from "vitest";
import { RenderQueuePanel } from "./RenderQueuePanel";
import { engineCall } from "../lib/engine";

vi.mock("../lib/engine",()=>({engineCall:vi.fn()}));
const comp={id:1,name:"Title",width:640,height:360,frameRate:30,duration:5,layers:[]};
const queue={items:[{id:4,compName:"Title",status:"Queued",statusLabel:"Queued",outputPath:"/old/Title.mp4",renderSettingsSummary:"Best",outputModuleSummary:"H.264"}],rendering:false};
const preview={revision:20,prefsRevision:1,root:"/delivery",requestedRoot:"/delivery",items:[{item:4,comp:1,compName:"Title",relativeFolder:"Titles/English",before:"/old/Title.mp4",template:"[compName].mp4",path:"/delivery/Titles/English/Title.mp4",outputs:["/delivery/Titles/English/Title.mp4"]}]};

function setup(revision=1){
  const execute=vi.fn().mockResolvedValue(true);
  const client=new QueryClient({defaultOptions:{queries:{retry:false}}});
  const view=render(<QueryClientProvider client={client}><RenderQueuePanel comp={comp} busy={false} revision={revision} execute={execute}/></QueryClientProvider>);
  return {...view,execute,client,rerenderPanel:(nextRevision:number,active=true)=>view.rerender(<QueryClientProvider client={client}><RenderQueuePanel comp={comp} busy={false} active={active} revision={nextRevision} execute={execute}/></QueryClientProvider>)};
}
async function select(){
  const user=userEvent.setup();
  await user.click(await screen.findByRole("checkbox",{name:"Renderauftrag Title auswählen"}));
  await user.type(screen.getByRole("textbox",{name:"Zielordner für gewählte Renderaufträge"}),"/delivery");
  await user.click(screen.getByRole("checkbox",{name:"Projektordner spiegeln"}));
  return user;
}
it("only requests a preview after opt-in and explicit submit; never edits or renders",async()=>{
  vi.mocked(engineCall).mockImplementation(async command=>command==="renderQueue.list"?queue:preview);
  const view=setup();const user=await select();
  expect(engineCall).toHaveBeenCalledExactlyOnceWith("renderQueue.list", { summary: true });
  await user.click(screen.getByRole("button",{name:"Ordnerziele prüfen (1)"}));
  expect(await screen.findByText("Vorschlag: /delivery/Titles/English/Title.mp4")).toBeTruthy();
  expect(engineCall).toHaveBeenLastCalledWith("renderQueue.previewProjectFolders",{root:"/delivery",items:[4]});
  expect(view.execute).not.toHaveBeenCalled();
  expect(screen.getByText(/Beim Prüfen werden keine Ordner erstellt/)).toBeTruthy();
  await user.click(screen.getByRole("checkbox",{name:"Projektordner spiegeln"}));
  expect(screen.queryByText(/Vorschlag:/)).toBeNull();
  expect(screen.getByRole("button",{name:"Ausgabeziele übernehmen (1)"})).toBeTruthy();
  expect(view.execute).not.toHaveBeenCalled();view.client.clear();
});

it.each(["root","selection","revision","inactive","unmount"])("discards late answers after %s changes",async change=>{
  let finish:(data:unknown)=>void=()=>{};
  vi.mocked(engineCall).mockImplementation(async command=>command==="renderQueue.list"?queue:new Promise(resolve=>{finish=resolve;}));
  const view=setup();const user=await select();
  await user.click(screen.getByRole("button",{name:"Ordnerziele prüfen (1)"}));
  await screen.findByRole("status");
  if(change==="root")fireEvent.change(screen.getByRole("textbox",{name:"Zielordner für gewählte Renderaufträge"}),{target:{value:"/other"}});
  if(change==="selection")await user.click(screen.getByRole("checkbox",{name:"Renderauftrag Title auswählen"}));
  if(change==="revision")view.rerenderPanel(2);
  if(change==="inactive")view.rerenderPanel(1,false);
  if(change==="unmount")view.unmount();
  await act(async()=>{finish(preview);});
  expect(screen.queryByText(/Vorschlag:/)).toBeNull();
  expect(view.execute).not.toHaveBeenCalled();view.client.clear();
});

it("requests the exact folder entered for a mirrored output preview", async () => {
  vi.mocked(engineCall).mockImplementation(async command => command === "renderQueue.list" ? queue : null);
  const view = setup();
  const user = await select();
  fireEvent.change(screen.getByRole("textbox", { name: "Zielordner für gewählte Renderaufträge" }), { target: { value: "/delivery " } });
  await user.click(screen.getByRole("button", { name: "Ordnerziele prüfen (1)" }));
  expect(engineCall).toHaveBeenCalledWith("renderQueue.previewProjectFolders", { root: "/delivery ", items: [4] });
  view.client.clear();
});

it("reports native errors and malformed/empty responses; explicit retry fetches new data",async()=>{
  const native=vi.fn().mockRejectedValueOnce(new Error("Projektordner enthält Traversal.")).mockResolvedValueOnce({...preview,items:[]}).mockResolvedValue(preview);
  vi.mocked(engineCall).mockImplementation(async command=>command==="renderQueue.list"?queue:native());
  const view=setup();const user=await select();
  for(const text of ["Traversal","unvollständig"]){
    await user.click(screen.getByRole("button",{name:"Ordnerziele prüfen (1)"}));
    await waitFor(()=>expect(screen.getByRole("alert").textContent).toContain(text));
    expect(screen.queryByText(/Vorschlag:/)).toBeNull();
  }
  await user.click(screen.getByRole("button",{name:"Ordnerziele prüfen (1)"}));
  await screen.findByText(/Vorschlag:/);
  expect(view.execute).not.toHaveBeenCalled();view.client.clear();
});

it("invalidates completed previews on edits and never revives them by restoring old input",async()=>{
  vi.mocked(engineCall).mockImplementation(async command=>command==="renderQueue.list"?queue:preview);
  const view=setup();const user=await select();
  await user.click(screen.getByRole("button",{name:"Ordnerziele prüfen (1)"}));await screen.findByText(/Vorschlag:/);
  const field=screen.getByRole("textbox",{name:"Zielordner für gewählte Renderaufträge"});
  fireEvent.change(field,{target:{value:"/other"}});fireEvent.change(field,{target:{value:"/delivery"}});
  expect(screen.queryByText(/Vorschlag:/)).toBeNull();
  expect(view.execute).not.toHaveBeenCalled();view.client.clear();
});

it("hides a preview when the queue target disappears",async()=>{
  vi.mocked(engineCall).mockImplementation(async command=>command==="renderQueue.list"?queue:preview);
  const view=setup();const user=await select();
  await user.click(screen.getByRole("button",{name:"Ordnerziele prüfen (1)"}));await screen.findByText(/Vorschlag:/);
  act(()=>view.client.setQueryData(["engine","render-queue",1],{items:[],rendering:false}));
  await waitFor(()=>expect(screen.queryByText(/Vorschlag:/)).toBeNull());
  expect(view.execute).not.toHaveBeenCalled();view.client.clear();
});

it("requires a new preview after returning to the render tab during an outstanding check", async () => {
  let finish: (data: unknown) => void = () => {};
  vi.mocked(engineCall).mockImplementation(async command => command === "renderQueue.list"
    ? queue : new Promise(resolve => { finish = resolve; }));
  const view = setup();
  const user = await select();
  await user.click(screen.getByRole("button", { name: "Ordnerziele prüfen (1)" }));
  await screen.findByText("Ordnerziele werden geprüft …");
  view.rerenderPanel(1, false);
  view.rerenderPanel(1, true);
  await act(async () => { finish(preview); });
  await waitFor(() => expect(screen.queryByText("Ordnerziele werden geprüft …")).toBeNull());
  expect(screen.queryByText(/Vorschlag:/)).toBeNull();
  vi.mocked(engineCall).mockImplementation(async command => command === "renderQueue.list" ? queue : preview);
  await user.click(screen.getByRole("button", { name: "Ordnerziele prüfen (1)" }));
  expect(await screen.findByText(/Vorschlag:/)).toBeTruthy();
  view.client.clear();
});

it("keeps a checked preview after an unchanged refresh and clears it when a secondary output changes", async () => {
  const item = queue.items[0];
  let secondaryPath = "/other/title.mov";
  vi.mocked(engineCall).mockImplementation(async command => command === "renderQueue.list"
    ? { ...queue, items: [{ ...item, extraOutputs: [{ summary: "ProRes", outputPath: secondaryPath }] }] } : preview);
  const view = setup();
  const user = await select();
  await user.click(screen.getByRole("button", { name: "Ordnerziele prüfen (1)" }));
  await user.click(await screen.findByRole("checkbox", { name: /Angezeigte Dateinamen festschreiben/ }));
  const refresh = () => view.client.refetchQueries({ queryKey: ["engine", "render-queue", 1] });
  await act(refresh);
  expect(screen.getByRole("button", { name: "Geprüfte Ordnerziele übernehmen (1)" })).toHaveProperty("disabled", false);
  secondaryPath = preview.items[0].path;
  await act(refresh);
  await waitFor(() => expect(screen.queryByText(/Vorschlag:/)).toBeNull());
  expect(view.execute).not.toHaveBeenCalled();
  view.client.clear();
});

it("isolates a replacement project with reused IDs from the previous pending response",async()=>{
  let finish:(data:unknown)=>void=()=>{};
  vi.mocked(engineCall).mockImplementation(async command=>command==="renderQueue.list"?queue:new Promise(resolve=>{finish=resolve;}));
  const previous=setup();const user=await select();
  await user.click(screen.getByRole("button",{name:"Ordnerziele prüfen (1)"}));await screen.findByRole("status");
  previous.unmount();
  const next=setup();await select();
  await act(async()=>{finish(preview);});
  expect(screen.queryByText(/Vorschlag:/)).toBeNull();
  expect(next.execute).not.toHaveBeenCalled();previous.client.clear();next.client.clear();
});

it("requires explicit template replacement consent and adopts checked targets in one command",async()=>{
  vi.mocked(engineCall).mockImplementation(async command=>command==="renderQueue.list"?queue:preview);
  const view=setup();const user=await select();
  await user.click(screen.getByRole("button",{name:"Ordnerziele prüfen (1)"}));
  const apply=await screen.findByRole("button",{name:"Geprüfte Ordnerziele übernehmen (1)"});
  expect(apply.hasAttribute("disabled")).toBe(true);
  expect(screen.getByText("Vorlage: [compName].mp4")).toBeTruthy();
  expect(view.execute).not.toHaveBeenCalled();
  await user.click(screen.getByRole("checkbox",{name:"Angezeigte Dateinamen festschreiben · Namensvorlagen ersetzen"}));
  await user.click(apply);
  await waitFor(()=>expect(view.execute).toHaveBeenCalledExactlyOnceWith("renderQueue.applyProjectFolders",{preview,freezeNames:true}));
  await waitFor(()=>expect(screen.getByRole("checkbox",{name:"Renderauftrag Title auswählen"})).toHaveProperty("ariaChecked", "false"));
  expect(screen.queryByText(/Vorschlag:/)).toBeNull();view.client.clear();
});

it("clears consent on a changed preview and reports a failed atomic adoption without success",async()=>{
  vi.mocked(engineCall).mockImplementation(async command=>command==="renderQueue.list"?queue:preview);
  const view=setup();view.execute.mockResolvedValue(false);const user=await select();
  await user.click(screen.getByRole("button",{name:"Ordnerziele prüfen (1)"}));
  await user.click(await screen.findByRole("checkbox",{name:"Angezeigte Dateinamen festschreiben · Namensvorlagen ersetzen"}));
  await user.click(screen.getByRole("button",{name:"Geprüfte Ordnerziele übernehmen (1)"}));
  expect((await screen.findByRole("alert")).textContent).toContain("fehlgeschlagen");
  expect(view.execute).toHaveBeenCalledOnce();
  await waitFor(()=>expect(screen.getByRole("button",{name:"Geprüfte Ordnerziele übernehmen (1)"}).hasAttribute("disabled")).toBe(true));
  view.rerenderPanel(2);expect(screen.queryByRole("checkbox",{name:/Dateinamen festschreiben/})).toBeNull();view.client.clear();
});
