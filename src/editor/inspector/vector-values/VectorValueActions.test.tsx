import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { PropertyPanel } from "../PropertyPanel";
import { engineCall } from "../../lib/engine";
import type { PropertyContext, PropertyGroup } from "../types/properties";

vi.mock("../../lib/engine",()=>({engineCall:vi.fn()}));
afterEach(()=>vi.resetAllMocks());
const tree:PropertyGroup={uid:0,path:"",name:"Layer",children:[{uid:1,path:"transform",name:"Transform",children:[{uid:11,path:"transform/position",name:"Position",type:"vec3",value:[1,2,3],keys:[]}]}]};
const context:PropertyContext={comp:1,layer:2,projectGeneration:1,time:1,frameRate:30,duration:5,start:0,stretch:100,busy:false,execute:vi.fn().mockResolvedValue(true)};
const snapshot={comp:1,layer:2,uid:11,path:"transform/position",name:"Position",type:"vec3",value:[10,20,30],time:1,animated:false,keyTime:null,keyMuted:false,hasExpression:false,revision:7};

it("keeps a copied snapshot through a layer change and clears it on a same-ID project replacement",async()=>{
 const user=userEvent.setup();vi.mocked(engineCall).mockResolvedValue(snapshot);
 const view=render(<PropertyPanel tree={tree} context={context}/>);
 await user.click(screen.getByRole("button",{name:"Position Wertaktionen"}));
 expect(screen.getByRole("menuitem",{name:"Nur Werte einsetzen"}).hasAttribute("aria-disabled")).toBe(true);
 await user.click(screen.getByRole("menuitem",{name:"XYZ-Wert kopieren"}));
 expect(await screen.findByRole("status")).toHaveProperty("textContent",expect.stringContaining("XYZ kopiert"));
 view.rerender(<PropertyPanel tree={null} context={null}/>);
 view.rerender(<PropertyPanel tree={tree} context={{...context,layer:3}}/>);
 await user.click(screen.getByRole("button",{name:"Position Wertaktionen"}));
 expect(screen.getByText("Position: 10 · 20 · 30")).toBeTruthy();
 expect(screen.getByRole("menuitem",{name:"Nur Werte einsetzen"}).hasAttribute("aria-disabled")).toBe(false);
 await user.keyboard("{Escape}");
 view.rerender(<PropertyPanel tree={tree} context={{...context,layer:3,projectGeneration:2}}/>);
 await user.click(screen.getByRole("button",{name:"Position Wertaktionen"}));
 expect(screen.getByText("Keine kopierten Vektorwerte.")).toBeTruthy();
 expect(screen.getByRole("menuitem",{name:"Nur Werte einsetzen"}).hasAttribute("aria-disabled")).toBe(true);
 expect(context.execute).not.toHaveBeenCalled();
});
it("disables value actions for incomplete input and exposes no vector action on colors/scalars",async()=>{
 const user=userEvent.setup();render(<PropertyPanel tree={tree} context={context}/>);
 await user.clear(screen.getByRole("spinbutton",{name:"Position X"}));
 await user.click(screen.getByRole("button",{name:"Position Wertaktionen"}));
 expect(screen.getByRole("menuitem",{name:"XYZ-Wert kopieren"}).hasAttribute("aria-disabled")).toBe(true);
 expect(screen.getByText("Eingabe zuerst übernehmen.")).toBeTruthy();expect(engineCall).not.toHaveBeenCalled();
});
