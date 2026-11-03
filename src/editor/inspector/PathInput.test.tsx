import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { PropertyField } from "../property-field";
import type { PropertyContext, PropertyValue } from "../types/properties";

const value={t:"Path",v:{vertices:[[0,0],[100,0],[100,100]],in_tangents:[[0,0],[-20,0],[0,-20]],out_tangents:[[20,0],[0,20],[0,0]],closed:true,feather:[{segment:1,t:.3,radius:10,tension:.5}],custom:"keep"},extra:"preserve"};
const property:PropertyValue={uid:12,path:"masks/mask/path",name:"Mask Path",type:"path",value,keys:[]};
const context:PropertyContext={comp:1,layer:2,time:0,frameRate:30,duration:5,start:0,stretch:100,busy:false,execute:async()=>true};
function submit(field:HTMLElement){const form=field.closest("form");if(!form)throw new Error("Missing form");fireEvent.submit(form);}

it("edits negative point coordinates without JSON and retains tangent and feather data",async()=>{
  const user=userEvent.setup(),execute=vi.fn().mockResolvedValue(true);
  render(<PropertyField property={property} context={{...context,execute}}/>);
  expect(screen.getByRole("img",{name:"Mask Path Pfadvorschau"})).toBeTruthy();
  expect(screen.queryByRole("textbox",{name:"Mask Path"})).toBeNull();
  await user.click(screen.getByRole("button",{name:"Pfad bearbeiten"}));
  const x=screen.getByRole("spinbutton",{name:"Mask Path Punkt X"});
  fireEvent.change(x,{target:{value:"-50.25"}});submit(x);
  await waitFor(()=>expect(execute).toHaveBeenCalledExactlyOnceWith("prop.set",expect.objectContaining({value:{...value,v:{...value.v,vertices:[[-50.25,0],[100,0],[100,100]]}}})));
});

it("retains unfinished coordinates without mutation and Escape restores them",async()=>{
  const user=userEvent.setup(),execute=vi.fn().mockResolvedValue(true);
  render(<PropertyField property={property} context={{...context,execute}}/>);
  await user.click(screen.getByRole("button",{name:"Pfad bearbeiten"}));
  const y=screen.getByRole("spinbutton",{name:"Mask Path Punkt Y"});fireEvent.change(y,{target:{value:""}});submit(y);
  expect(screen.getByRole("alert")).toBeTruthy();expect(execute).not.toHaveBeenCalled();expect(y).toHaveProperty("value","");
  fireEvent.keyDown(y,{key:"Escape"});expect(y).toHaveProperty("value","0");
});

it("selects another point and edits incoming tangents independently",async()=>{
  const user=userEvent.setup(),execute=vi.fn().mockResolvedValue(true);
  render(<PropertyField property={property} context={{...context,execute}}/>);
  await user.click(screen.getByRole("button",{name:"Pfad bearbeiten"}));
  await user.click(screen.getByRole("combobox",{name:"Mask Path Punkt"}));await user.click(screen.getByRole("option",{name:"Punkt 2"}));
  expect(screen.getByRole("spinbutton",{name:"Mask Path Punkt X"})).toHaveProperty("value","100");
  await user.click(screen.getByRole("button",{name:"Tangenten"}));
  const x=screen.getByRole("spinbutton",{name:"Mask Path Eingang X"});fireEvent.change(x,{target:{value:"-30"}});submit(x);
  await waitFor(()=>expect(execute).toHaveBeenCalledExactlyOnceWith("prop.set",expect.objectContaining({value:{...value,v:{...value.v,in_tangents:[[0,0],[-30,0],[0,-20]]}}})));
});

it("keeps empty and short-tangent paths usable and restores open/closed selection",async()=>{
  const user=userEvent.setup(),execute=vi.fn().mockResolvedValue(true);
  const {rerender}=render(<PropertyField property={{...property,value:{...value,v:{...value.v,vertices:[],in_tangents:[],out_tangents:[]}}}} context={{...context,execute}}/>);
  expect(screen.getByText("Keine Punkte")).toBeTruthy();
  await user.click(screen.getByRole("button",{name:"Pfad bearbeiten"}));expect(screen.getByRole("combobox",{name:"Mask Path Punkt"})).toHaveProperty("disabled",true);
  rerender(<PropertyField property={{...property,value:{...value,v:{...value.v,in_tangents:[]}}}} context={{...context,execute}}/>);
  await user.click(screen.getByRole("button",{name:"Tangenten"}));
  const x=screen.getByRole("spinbutton",{name:"Mask Path Eingang X"});expect(x).toHaveProperty("value","0");fireEvent.change(x,{target:{value:"10"}});submit(x);
  await waitFor(()=>expect(execute).toHaveBeenCalledWith("prop.set",expect.objectContaining({value:{...value,v:{...value.v,in_tangents:[[10,0],[0,0],[0,0]]}}})));
  await user.click(screen.getByRole("combobox",{name:"Mask Path Pfadart"}));await user.click(screen.getByRole("option",{name:"Offen"}));
  submit(x);await waitFor(()=>expect(execute).toHaveBeenLastCalledWith("prop.set",expect.objectContaining({value:expect.objectContaining({v:expect.objectContaining({closed:false})})})));
});

it("preserves the focused coordinate across snapshots and isolates busy writes",async()=>{
  const user=userEvent.setup(),execute=vi.fn().mockResolvedValue(true);
  const {rerender}=render(<PropertyField property={property} context={{...context,execute}}/>);
  await user.click(screen.getByRole("button",{name:"Pfad bearbeiten"}));const x=screen.getByRole("spinbutton",{name:"Mask Path Punkt X"});x.focus();
  rerender(<PropertyField property={{...property,value:{...value,v:{...value.v,vertices:[[5,0],[100,0],[100,100]]}}}} context={{...context,execute}}/>);
  expect(screen.getByRole("spinbutton",{name:"Mask Path Punkt X"})).toBe(x);expect(x).toHaveProperty("value","5");expect(document.activeElement).toBe(x);
  rerender(<PropertyField property={property} context={{...context,execute,busy:true}}/>);fireEvent.change(x,{target:{value:"10"}});submit(x);expect(execute).not.toHaveBeenCalled();expect(x).toHaveProperty("readOnly",true);
});
