import { act,render,screen,waitFor,within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient,QueryClientProvider } from "@tanstack/react-query";
import { beforeEach,expect,it,vi } from "vitest";
import { engineCall } from "../../lib/engine";
import { TextReplaceLauncher } from "./TextReplaceLauncher";
import { textMatchSchema,textSearchSchema } from "./lib/text-replace";
import { z } from "zod";
import fixture from "./test/search.json";
import type { TextReplaceProps } from "./types/text-replace";

vi.mock("../../lib/engine",()=>({engineCall:vi.fn()}));
const execute=vi.fn();
const props:TextReplaceProps={comps:fixture.comps,generation:1,revision:14,busy:false,execute};
function view(extra:Partial<TextReplaceProps>={}) {return <QueryClientProvider client={new QueryClient()}><TextReplaceLauncher {...props} {...extra} /></QueryClientProvider>;}
beforeEach(()=>{
 execute.mockReset().mockResolvedValue(true);
 vi.mocked(engineCall).mockReset().mockImplementation(async(command,params)=>{
  if(command==="text.searchContent")return fixture;
  const request=z.object({selected:z.array(textMatchSchema),replacement:z.string(),expectedSearch:textSearchSchema}).passthrough().parse(params);
  const changes=fixture.targets.filter(t=>request.selected.some(m=>m.comp===t.comp && m.layer===t.layer)).map(t=>{
   const selected=request.selected.filter(m=>m.comp===t.comp && m.layer===t.layer);const chars=Array.from(t.before.text);
   for(const m of [...selected].sort((a,b)=>b.start-a.start))chars.splice(m.start,m.end-m.start,...Array.from(request.replacement));
   return {comp:t.comp,layer:t.layer,prop:t.prop,before:t.before,after:{...t.before,text:chars.join("")},matches:selected.length};
  });
  return {search:fixture,selected:request.selected,replacement:request.replacement,changes,changedTargets:changes.filter(c=>c.before.text!==c.after.text).length};
 });
});
async function search() {
 const user=userEvent.setup();await user.click(screen.getByRole("button",{name:"Text finden …"}));
 expect(screen.getByRole("button",{name:"Text suchen"})).toHaveProperty("disabled",true);
 for(const comp of fixture.comps)await user.click(screen.getByRole("checkbox",{name:comp.name}));
 await user.type(screen.getByRole("textbox",{name:"Suchtext"}),"AA");await user.click(screen.getByRole("button",{name:"Text suchen"}));
 await screen.findByText(/^4 Treffer$/);return user;
}
async function preview() {
 const user=await search();
 for(const name of ["First #1 / Title #2","Second #10 / Title #11"])await user.click(within(screen.getByRole("region",{name})).getAllByRole("checkbox")[0] as HTMLElement);
 expect(screen.getByRole("button",{name:"Ersetzung prüfen"})).toHaveProperty("disabled",true);
 await user.type(screen.getByRole("textbox",{name:"Ersetzen durch"}),"$1🌿");
 await user.click(screen.getByRole("button",{name:"Ersetzung prüfen"}));await screen.findByRole("region",{name:"Ersetzungsvorschau"});return user;
}
it("starts with no automatic targets/hits and applies exactly one separately confirmed full plan",async()=>{
 render(view());const user=await preview();
 expect(execute).not.toHaveBeenCalled();expect(screen.getByRole("button",{name:"Ersetzungen anwenden"})).toHaveProperty("disabled",true);
 await user.click(screen.getByRole("checkbox",{name:/gemeinsam übernehmen/}));
 await user.dblClick(screen.getByRole("button",{name:"Ersetzungen anwenden"}));
 expect(execute).toHaveBeenCalledTimes(1);expect(execute.mock.calls[0]?.[0]).toBe("text.replaceMatches");
 expect(execute.mock.calls[0]?.[1]).toMatchObject({comps:[1,10],needle:"AA",replacement:"$1🌿",confirmReplace:true,selected:[{comp:1,layer:2,prop:3,start:0,end:2},{comp:10,layer:11,prop:12,start:0,end:2}]});
 await waitFor(()=>expect(screen.queryByRole("dialog")).toBeNull());
});
it("withdraws plan and consent after replacement/match/comp changes; explicit empty replacement is supported",async()=>{
 render(view());const user=await preview();await user.click(screen.getByRole("checkbox",{name:/gemeinsam übernehmen/}));
 await user.click(screen.getByRole("checkbox",{name:"Leerer Ersatz · löschen"}));expect(screen.queryByRole("region",{name:"Ersetzungsvorschau"})).toBeNull();
 await user.click(screen.getByRole("button",{name:"Ersetzung prüfen"}));await screen.findByRole("region",{name:"Ersetzungsvorschau"});
 expect(screen.getByRole("checkbox",{name:/gemeinsam übernehmen/}).getAttribute("aria-checked")).toBe("false");
 await user.click(screen.getByRole("button",{name:"Trefferwahl ändern"}));
 await user.click(within(screen.getByRole("region",{name:"First #1 / Title #2"})).getAllByRole("checkbox")[0] as HTMLElement);
 expect(screen.queryByRole("region",{name:"Ersetzungsvorschau"})).toBeNull();
 await user.click(screen.getByRole("checkbox",{name:"Second"}));expect(screen.queryByText(/^4 Treffer$/)).toBeNull();expect(execute).not.toHaveBeenCalled();
});
it("reports no-op, search/plan/apply failure and permits cancelling without mutation",async()=>{
 render(view());const user=await search();await user.click(within(screen.getByRole("region",{name:"First #1 / Title #2"})).getAllByRole("checkbox")[0] as HTMLElement);
 await user.type(screen.getByRole("textbox",{name:"Ersetzen durch"}),"AA");await user.click(screen.getByRole("button",{name:"Ersetzung prüfen"}));await screen.findByText("Keine Änderung.");
 expect(screen.queryByRole("button",{name:"Ersetzungen anwenden"})).toBeNull();
 vi.mocked(engineCall).mockRejectedValueOnce("Suchübersicht veraltet.");await user.clear(screen.getByRole("textbox",{name:"Ersetzen durch"}));await user.type(screen.getByRole("textbox",{name:"Ersetzen durch"}),"X");
 await user.click(screen.getByRole("button",{name:"Ersetzung prüfen"}));expect((await screen.findByRole("alert")).textContent).toContain("veraltet");
 await user.click(screen.getByRole("button",{name:"Ersetzung prüfen"}));await screen.findByRole("region",{name:"Ersetzungsvorschau"});
 execute.mockResolvedValueOnce(false);await user.click(screen.getByRole("checkbox",{name:/gemeinsam übernehmen/}));await user.click(screen.getByRole("button",{name:"Ersetzungen anwenden"}));
 expect((await screen.findByRole("alert")).textContent).toContain("nicht übernommen");expect(screen.queryByRole("region",{name:"Ersetzungsvorschau"})).toBeNull();
 await user.keyboard("{Escape}");await waitFor(()=>expect(screen.queryByRole("dialog")).toBeNull());expect(execute).toHaveBeenCalledTimes(1);
});
it("does not inherit old results or confirmation across revision/project changes or late responses",async()=>{
 const {rerender}=render(view());const user=await preview();rerender(view({generation:2}));await waitFor(()=>expect(screen.queryByRole("dialog")).toBeNull());
 await user.click(screen.getByRole("button",{name:"Text finden …"}));expect(screen.getByRole("textbox",{name:"Suchtext"})).toHaveProperty("value","");
 expect(screen.getByRole("checkbox",{name:"First"}).getAttribute("aria-checked")).toBe("false");
 rerender(view({revision:15}));await waitFor(()=>expect(screen.queryByRole("dialog")).toBeNull());
 let resolve:(value:unknown)=>void=()=>{};vi.mocked(engineCall).mockImplementationOnce(()=>new Promise(r=>{resolve=r;}));
 await user.click(screen.getByRole("button",{name:"Text finden …"}));for(const name of ["First","Second"])await user.click(screen.getByRole("checkbox",{name}));
 await user.type(screen.getByRole("textbox",{name:"Suchtext"}),"AA");await user.click(screen.getByRole("button",{name:"Text suchen"}));
 rerender(view({generation:3,revision:16}));await act(async()=>resolve(fixture));await waitFor(()=>expect(screen.queryByRole("dialog")).toBeNull());
 await user.click(screen.getByRole("button",{name:"Text finden …"}));expect(screen.queryByText(/^4 Treffer$/)).toBeNull();expect(execute).not.toHaveBeenCalled();
});
it("locks duplicate apply/close/target changes while applying and blocks busy entry",async()=>{
 const {rerender}=render(view({busy:true}));expect(screen.getByRole("button",{name:"Text finden …"})).toHaveProperty("disabled",true);rerender(view());
 const user=await preview();let finish:(value:boolean)=>void=()=>{};execute.mockImplementationOnce(()=>new Promise(r=>{finish=r;}));
 await user.click(screen.getByRole("checkbox",{name:/gemeinsam übernehmen/}));await user.click(screen.getByRole("button",{name:"Ersetzungen anwenden"}));
 await user.keyboard("{Escape}");expect(screen.getByRole("dialog")).toBeTruthy();expect(screen.queryByRole("button",{name:"Schließen"})).toBeNull();
 expect(screen.getByRole("checkbox",{name:"First"})).toHaveProperty("disabled",true);
 await act(async()=>finish(true));await waitFor(()=>expect(screen.queryByRole("dialog")).toBeNull());
});

it("blocks uncommitted Inspector text without committing drafts and resets an old pending-apply lock on project switch",async()=>{
 const {rerender}=render(view());const user=await preview();
 const editor=document.createElement("div");editor.className="editor";editor.innerHTML='<form data-text-draft-dirty="true"></form>';document.body.append(editor);
 try {
  await user.click(screen.getByRole("checkbox",{name:/gemeinsam übernehmen/}));await user.click(screen.getByRole("button",{name:"Ersetzungen anwenden"}));
  expect((await screen.findByRole("alert")).textContent).toContain("Texteingabe zuerst");expect(execute).not.toHaveBeenCalled();
 } finally {editor.remove();}
 await user.click(screen.getByRole("button",{name:"Ersetzung prüfen"}));await screen.findByRole("region",{name:"Ersetzungsvorschau"});
 let finish:(value:boolean)=>void=()=>{};execute.mockImplementationOnce(()=>new Promise(r=>{finish=r;}));
 await user.click(screen.getByRole("checkbox",{name:/gemeinsam übernehmen/}));await user.click(screen.getByRole("button",{name:"Ersetzungen anwenden"}));
 rerender(view({generation:2}));await waitFor(()=>expect(screen.queryByRole("dialog")).toBeNull());
 await user.click(screen.getByRole("button",{name:"Text finden …"}));expect(screen.getByRole("button",{name:"Schließen"})).toBeTruthy();
 await act(async()=>finish(true));expect(screen.getByRole("dialog")).toBeTruthy();
 await user.keyboard("{Escape}");await waitFor(()=>expect(screen.queryByRole("dialog")).toBeNull());
});

it("shows blocked style-boundary hits and skipped layers honestly; deletion is explicit and visible in the plan",async()=>{
 const blocked=structuredClone(fixture);const second=blocked.targets[1];if(!second)throw new Error("fixture");
 second.hits[1]={start:4,end:6,supported:false,style:null,reason:"Treffer überschreitet Zeichenstilgrenze"} as unknown as typeof second.hits[number];
 Object.assign(blocked,{textLayers:3,scannedLayers:3,unsupported:[{comp:1,compName:"First",layer:5,layerName:"Countdown",reason:"Animierter Source Text; alle Text-Keyframes ausgelassen"}]});
 const answer=vi.mocked(engineCall).getMockImplementation();
 vi.mocked(engineCall).mockImplementation(async(command,params)=>command==="text.searchContent"?blocked:{...await answer?.(command,params) as object,search:blocked});
 render(view());const user=await search();
 const layer=screen.getByRole("region",{name:"Second #10 / Title #11"});
 expect(within(layer).getByRole("checkbox",{name:"Zeichen 5–6"})).toHaveProperty("disabled",true);
 await user.click(screen.getByRole("button",{name:"Alle wählbaren Treffer auswählen"}));
 expect(screen.getByText("3 von 4 Treffern gewählt")).toBeTruthy();
 expect(within(layer).getByRole("checkbox",{name:"Zeichen 5–6"}).getAttribute("aria-checked")).toBe("false");
 await user.click(screen.getByRole("button",{name:"Auswahl aufheben"}));
 expect(screen.getByText("0 von 4 Treffern gewählt")).toBeTruthy();
 expect(execute).not.toHaveBeenCalled();
 expect(within(layer).getByText(/Nicht wählbar: Treffer überschreitet Zeichenstilgrenze/)).toBeTruthy();
 expect(screen.getByRole("button",{name:/1 Textebene ausgelassen/})).toBeTruthy();
 await user.click(within(layer).getByRole("checkbox",{name:"Zeichen 1–2"}));
 const field=screen.getByRole("textbox",{name:"Ersetzen durch"});
 await user.type(field,"X");await user.clear(field);
 expect(screen.getByText("Noch kein Ersatz gesetzt.")).toBeTruthy();expect(screen.getByRole("button",{name:"Ersetzung prüfen"})).toHaveProperty("disabled",true);
 await user.click(screen.getByRole("checkbox",{name:"Leerer Ersatz · löschen"}));
 expect(field).toHaveProperty("disabled",true);expect(screen.getByText("Gewählte Treffer werden gelöscht.")).toBeTruthy();
 await user.click(screen.getByRole("button",{name:"Ersetzung prüfen"}));
 const plan=await screen.findByRole("region",{name:"Ersetzungsvorschau"});
 const change=within(plan).getByRole("article",{name:"Second #10 / Title #11"});
 expect(change.querySelector("del")?.textContent).toBe("AA");expect(change.querySelector("ins[data-empty]")).not.toBeNull();
 expect(within(plan).getByText("löschen")).toBeTruthy();expect(within(plan).getByText(/1 von 4 Treffern, 1 Textebene ändert sich, 1 Textebene ausgelassen/)).toBeTruthy();
 expect(execute).not.toHaveBeenCalled();
});

it("focuses the current search failure and retries into the results without applying",async()=>{
 render(view());const user=userEvent.setup();
 await user.click(screen.getByRole("button",{name:"Text finden …"}));
 await user.click(screen.getByRole("checkbox",{name:"First"}));await user.click(screen.getByRole("checkbox",{name:"Second"}));
 await user.type(screen.getByRole("textbox",{name:"Suchtext"}),"AA");vi.mocked(engineCall).mockRejectedValueOnce("Synthetischer Suchfehler");
 await user.click(screen.getByRole("button",{name:"Text suchen"}));const alert=await screen.findByRole("alert");
 expect(document.activeElement).toBe(alert);expect(alert.textContent).toContain("Suchfehler");
 await user.click(screen.getByRole("button",{name:"Text suchen"}));await screen.findByText(/^4 Treffer$/);
 expect(document.activeElement).toBe(screen.getByRole("region",{name:"Suchtreffer"}));expect(execute).not.toHaveBeenCalled();
});

it("does not steal focus for a delayed failure or focus an old project's response",async()=>{
 const {rerender}=render(view());const user=userEvent.setup();
 await user.click(screen.getByRole("button",{name:"Text finden …"}));
 for(const name of ["First","Second"])await user.click(screen.getByRole("checkbox",{name}));
 await user.type(screen.getByRole("textbox",{name:"Suchtext"}),"AA");
 let reject:(cause:unknown)=>void=()=>{};vi.mocked(engineCall).mockImplementationOnce(()=>new Promise((_,r)=>{reject=r;}));
 await user.click(screen.getByRole("button",{name:"Text suchen"}));
 const close=screen.getByRole("button",{name:"Schließen"});close.focus();
 await act(async()=>reject("Verzögerter Suchfehler"));await screen.findByRole("alert");expect(document.activeElement).toBe(close);
 vi.mocked(engineCall).mockImplementationOnce(()=>new Promise((_,r)=>{reject=r;}));await user.click(screen.getByRole("button",{name:"Text suchen"}));
 rerender(view({generation:2}));await waitFor(()=>expect(screen.queryByRole("dialog")).toBeNull());
 await user.click(screen.getByRole("button",{name:"Text finden …"}));const input=screen.getByRole("textbox",{name:"Suchtext"});await user.click(input);
 await act(async()=>reject("Alter Projektfehler"));expect(document.activeElement).toBe(input);expect(screen.queryByRole("alert")).toBeNull();expect(execute).not.toHaveBeenCalled();
});

it("requires explicit deletion again after changing back to the unset replacement mode",async()=>{
 render(view());const user=await preview();await user.click(screen.getByRole("checkbox",{name:/gemeinsam übernehmen/}));
 const deleting=screen.getByRole("checkbox",{name:"Leerer Ersatz · löschen"});await user.click(deleting);await user.click(deleting);
 expect(screen.getByRole("textbox",{name:"Ersetzen durch"})).toHaveProperty("value","");expect(screen.getByRole("button",{name:"Ersetzung prüfen"})).toHaveProperty("disabled",true);
 await user.click(deleting);await user.click(screen.getByRole("button",{name:"Ersetzung prüfen"}));await screen.findByRole("region",{name:"Ersetzungsvorschau"});
 expect(screen.getByRole("checkbox",{name:/gemeinsam übernehmen/}).getAttribute("aria-checked")).toBe("false");
 await user.click(screen.getByRole("checkbox",{name:/gemeinsam übernehmen/}));await user.dblClick(screen.getByRole("button",{name:"Ersetzungen anwenden"}));
 expect(execute).toHaveBeenCalledTimes(1);expect(execute.mock.calls[0]?.[1]).toMatchObject({replacement:"",confirmReplace:true,expectedPlan:{replacement:""}});
});

it("does not reopen a discarded plan when the previous composition inventory returns",async()=>{
 const {rerender}=render(view());await preview();rerender(view({comps:fixture.comps.slice(0,1)}));await waitFor(()=>expect(screen.queryByRole("dialog")).toBeNull());
 rerender(view());expect(screen.queryByRole("dialog")).toBeNull();expect(execute).not.toHaveBeenCalled();
});

it("focuses a failed search when Radix falls back to the dialog after disabling its initiator",async()=>{
 render(view());const user=userEvent.setup();await user.click(screen.getByRole("button",{name:"Text finden …"}));
 for(const name of ["First","Second"])await user.click(screen.getByRole("checkbox",{name}));
 await user.type(screen.getByRole("textbox",{name:"Suchtext"}),"AA");let reject:(cause:unknown)=>void=()=>{};
 vi.mocked(engineCall).mockImplementationOnce(()=>new Promise((_,r)=>{reject=r;}));await user.click(screen.getByRole("button",{name:"Text suchen"}));
 screen.getByRole("dialog").focus();await act(async()=>reject("Suchfehler"));expect(document.activeElement).toBe(await screen.findByRole("alert"));
});

it("keeps the replacement field focused when typing invalidates an existing plan",async()=>{
 render(view());const user=await preview();const field=screen.getByRole("textbox",{name:"Ersetzen durch"});
 await user.type(field,"!");expect(document.activeElement).toBe(field);expect(field).toHaveProperty("value","$1🌿!");
 expect(screen.queryByRole("region",{name:"Ersetzungsvorschau"})).toBeNull();expect(execute).not.toHaveBeenCalled();
});
