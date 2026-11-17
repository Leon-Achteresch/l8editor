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
 await screen.findByText(/4 Treffer/);return user;
}
async function preview() {
 const user=await search();
 for(const name of ["First / Title","Second / Title"])await user.click(within(screen.getByRole("region",{name})).getAllByRole("checkbox")[0] as HTMLElement);
 expect(screen.getByRole("button",{name:"Ersetzung prüfen"})).toHaveProperty("disabled",true);
 await user.type(screen.getByRole("textbox",{name:"Ersetzungstext"}),"$1🌿");
 await user.click(screen.getByRole("button",{name:"Ersetzung prüfen"}));await screen.findByRole("region",{name:"Ersetzungsvorschau"});return user;
}
it("starts with no automatic targets/hits and applies exactly one separately confirmed full plan",async()=>{
 render(view());const user=await preview();
 expect(execute).not.toHaveBeenCalled();expect(screen.getByRole("button",{name:"Ersetzungen anwenden"})).toHaveProperty("disabled",true);
 await user.click(screen.getByRole("checkbox",{name:"Alle gezeigten Ersetzungen gemeinsam übernehmen"}));
 await user.dblClick(screen.getByRole("button",{name:"Ersetzungen anwenden"}));
 expect(execute).toHaveBeenCalledTimes(1);expect(execute.mock.calls[0]?.[0]).toBe("text.replaceMatches");
 expect(execute.mock.calls[0]?.[1]).toMatchObject({comps:[1,10],needle:"AA",replacement:"$1🌿",confirmReplace:true,selected:[{comp:1,layer:2,prop:3,start:0,end:2},{comp:10,layer:11,prop:12,start:0,end:2}]});
 await waitFor(()=>expect(screen.queryByRole("dialog")).toBeNull());
});
it("withdraws plan and consent after replacement/match/comp changes; explicit empty replacement is supported",async()=>{
 render(view());const user=await preview();await user.click(screen.getByRole("checkbox",{name:"Alle gezeigten Ersetzungen gemeinsam übernehmen"}));
 await user.click(screen.getByRole("checkbox",{name:"Leerer Ersatz · löschen"}));expect(screen.queryByRole("region",{name:"Ersetzungsvorschau"})).toBeNull();
 await user.click(screen.getByRole("button",{name:"Ersetzung prüfen"}));await screen.findByRole("region",{name:"Ersetzungsvorschau"});
 expect(screen.getByRole("checkbox",{name:"Alle gezeigten Ersetzungen gemeinsam übernehmen"}).getAttribute("aria-checked")).toBe("false");
 await user.click(screen.getByRole("button",{name:"Trefferwahl ändern"}));
 await user.click(within(screen.getByRole("region",{name:"First / Title"})).getAllByRole("checkbox")[0] as HTMLElement);
 expect(screen.queryByRole("region",{name:"Ersetzungsvorschau"})).toBeNull();
 await user.click(screen.getByRole("checkbox",{name:"Second"}));expect(screen.queryByText(/4 Treffer/)).toBeNull();expect(execute).not.toHaveBeenCalled();
});
it("reports no-op, search/plan/apply failure and permits cancelling without mutation",async()=>{
 render(view());const user=await search();await user.click(within(screen.getByRole("region",{name:"First / Title"})).getAllByRole("checkbox")[0] as HTMLElement);
 await user.type(screen.getByRole("textbox",{name:"Ersetzungstext"}),"AA");await user.click(screen.getByRole("button",{name:"Ersetzung prüfen"}));await screen.findByText("Keine Änderung.");
 expect(screen.queryByRole("button",{name:"Ersetzungen anwenden"})).toBeNull();
 vi.mocked(engineCall).mockRejectedValueOnce("Suchübersicht veraltet.");await user.clear(screen.getByRole("textbox",{name:"Ersetzungstext"}));await user.type(screen.getByRole("textbox",{name:"Ersetzungstext"}),"X");
 await user.click(screen.getByRole("button",{name:"Ersetzung prüfen"}));expect((await screen.findByRole("alert")).textContent).toContain("veraltet");
 await user.click(screen.getByRole("button",{name:"Ersetzung prüfen"}));await screen.findByRole("region",{name:"Ersetzungsvorschau"});
 execute.mockResolvedValueOnce(false);await user.click(screen.getByRole("checkbox",{name:"Alle gezeigten Ersetzungen gemeinsam übernehmen"}));await user.click(screen.getByRole("button",{name:"Ersetzungen anwenden"}));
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
 await user.click(screen.getByRole("button",{name:"Text finden …"}));expect(screen.queryByText(/4 Treffer/)).toBeNull();expect(execute).not.toHaveBeenCalled();
});
it("locks duplicate apply/close/target changes while applying and blocks busy entry",async()=>{
 const {rerender}=render(view({busy:true}));expect(screen.getByRole("button",{name:"Text finden …"})).toHaveProperty("disabled",true);rerender(view());
 const user=await preview();let finish:(value:boolean)=>void=()=>{};execute.mockImplementationOnce(()=>new Promise(r=>{finish=r;}));
 await user.click(screen.getByRole("checkbox",{name:"Alle gezeigten Ersetzungen gemeinsam übernehmen"}));await user.click(screen.getByRole("button",{name:"Ersetzungen anwenden"}));
 await user.keyboard("{Escape}");expect(screen.getByRole("dialog")).toBeTruthy();expect(screen.queryByRole("button",{name:"Schließen"})).toBeNull();
 expect(screen.getByRole("checkbox",{name:"First"})).toHaveProperty("disabled",true);
 await act(async()=>finish(true));await waitFor(()=>expect(screen.queryByRole("dialog")).toBeNull());
});

it("blocks uncommitted Inspector text without committing drafts and resets an old pending-apply lock on project switch",async()=>{
 const {rerender}=render(view());const user=await preview();
 const editor=document.createElement("div");editor.className="editor";editor.innerHTML='<form data-text-draft-dirty="true"></form>';document.body.append(editor);
 try {
  await user.click(screen.getByRole("checkbox",{name:"Alle gezeigten Ersetzungen gemeinsam übernehmen"}));await user.click(screen.getByRole("button",{name:"Ersetzungen anwenden"}));
  expect((await screen.findByRole("alert")).textContent).toContain("Texteingabe zuerst");expect(execute).not.toHaveBeenCalled();
 } finally {editor.remove();}
 await user.click(screen.getByRole("button",{name:"Ersetzung prüfen"}));await screen.findByRole("region",{name:"Ersetzungsvorschau"});
 let finish:(value:boolean)=>void=()=>{};execute.mockImplementationOnce(()=>new Promise(r=>{finish=r;}));
 await user.click(screen.getByRole("checkbox",{name:"Alle gezeigten Ersetzungen gemeinsam übernehmen"}));await user.click(screen.getByRole("button",{name:"Ersetzungen anwenden"}));
 rerender(view({generation:2}));await waitFor(()=>expect(screen.queryByRole("dialog")).toBeNull());
 await user.click(screen.getByRole("button",{name:"Text finden …"}));expect(screen.getByRole("button",{name:"Schließen"})).toBeTruthy();
 await act(async()=>finish(true));expect(screen.getByRole("dialog")).toBeTruthy();
 await user.keyboard("{Escape}");await waitFor(()=>expect(screen.queryByRole("dialog")).toBeNull());
});
