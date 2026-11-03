import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { PropertyField } from "../property-field";
import type { PropertyContext, PropertyValue } from "../types/properties";

const value = { t: "Gradient", v: { colors: [[0,[1,0,0,.4]],[1,[0,0,1,1]]], opacities: [[0,.8],[1,1]], custom: "preserve" }, extra: "keep" };
const property: PropertyValue = { uid: 12, name: "Colors", path: "contents/gradient/colors", type: "gradient", value, keys: [] };
const context: PropertyContext = { comp: 1, layer: 2, time: 0, frameRate: 30, duration: 5, start: 0, stretch: 100, busy: false, execute: async()=>true };
function submit(control: HTMLElement) { const form=control.closest("form"); if (!form) throw new Error("Missing form"); fireEvent.submit(form); }

it("exposes colors on demand without JSON and preserves native alpha and metadata", async()=>{
  const user=userEvent.setup(), execute=vi.fn().mockResolvedValue(true);
  render(<PropertyField property={property} context={{...context,execute}}/>);
  expect(screen.getByRole("img",{name:"Colors Verlaufsvorschau"})).toBeTruthy();
  expect(screen.queryByRole("textbox",{name:"Colors"})).toBeNull();
  await user.click(screen.getByRole("button",{name:"Verlauf bearbeiten"}));
  const position=screen.getByRole("spinbutton",{name:"Colors Farbposition"});
  fireEvent.change(position,{target:{value:"25"}});
  fireEvent.change(screen.getByLabelText("Colors Stoppfarbe"),{target:{value:"#00ff00"}});
  submit(position);
  await waitFor(()=>expect(execute).toHaveBeenCalledExactlyOnceWith("prop.set",expect.objectContaining({value:{...value,v:{...value.v,colors:[[.25,[0,1,0,.4]],[1,[0,0,1,1]]]}}})));
});

it("retains incomplete and out-of-range values, recovers, and resets with Escape",async()=>{
  const user=userEvent.setup(),execute=vi.fn().mockResolvedValue(true);
  render(<PropertyField property={property} context={{...context,execute}}/>);
  await user.click(screen.getByRole("button",{name:"Verlauf bearbeiten"}));
  const field=screen.getByRole("spinbutton",{name:"Colors Farbalpha"});
  for(const draft of ["","-1","101"]){fireEvent.change(field,{target:{value:draft}});submit(field);expect(screen.getByRole("alert")).toBeTruthy();expect(execute).not.toHaveBeenCalled();expect(field).toHaveProperty("value",draft);}
  fireEvent.change(field,{target:{value:"50"}});submit(field);
  await waitFor(()=>expect(execute).toHaveBeenCalledTimes(1));
  fireEvent.change(field,{target:{value:"25"}});fireEvent.keyDown(field,{key:"Escape"});
  expect(field).toHaveProperty("value","40");
});

it("adds, selects and removes independent opacity stops including the empty fallback",async()=>{
  const user=userEvent.setup(),execute=vi.fn().mockResolvedValue(true);
  render(<PropertyField property={property} context={{...context,execute}}/>);
  await user.click(screen.getByRole("button",{name:"Verlauf bearbeiten"}));
  await user.click(screen.getByRole("button",{name:"Deckkraftstopps"}));
  await user.click(screen.getByRole("button",{name:"Colors Deckkraftstopp hinzufügen"}));
  expect(screen.getByRole("spinbutton",{name:"Colors Deckkraftposition"})).toHaveProperty("value","50");
  const alpha=screen.getByRole("spinbutton",{name:"Colors Stoppdeckkraft"});
  fireEvent.change(alpha,{target:{value:"30"}});submit(alpha);
  await waitFor(()=>expect(execute).toHaveBeenCalledWith("prop.set",expect.objectContaining({value:{...value,v:{...value.v,opacities:[[0,.8],[.5,.3],[1,1]]}}})));
  for(let i=0;i<3;i++)await user.click(screen.getByRole("button",{name:"Colors Deckkraftstopp entfernen"}));
  expect(screen.queryByRole("spinbutton",{name:"Colors Stoppdeckkraft"})).toBeNull();
  expect(screen.getByRole("button",{name:"Colors Deckkraftstopp entfernen"})).toHaveProperty("disabled",true);
  await user.click(screen.getByRole("button",{name:"Colors Deckkraftstopp hinzufügen"}));
  expect(screen.getByRole("spinbutton",{name:"Colors Stoppdeckkraft"})).toHaveProperty("value","100");
});

it("keeps native controls mounted across snapshots and blocks writes while busy",async()=>{
  const user=userEvent.setup(),execute=vi.fn().mockResolvedValue(true);
  const {rerender}=render(<PropertyField property={property} context={{...context,execute}}/>);
  await user.click(screen.getByRole("button",{name:"Verlauf bearbeiten"}));
  const field=screen.getByRole("spinbutton",{name:"Colors Farbposition"});field.focus();
  rerender(<PropertyField property={{...property,value:{...value,v:{...value.v,colors:[[.2,[1,0,0,.4]],[1,[0,0,1,1]]]}}}} context={{...context,execute}}/>);
  expect(screen.getByRole("spinbutton",{name:"Colors Farbposition"})).toBe(field);expect(field).toHaveProperty("value","20");expect(document.activeElement).toBe(field);
  rerender(<PropertyField property={property} context={{...context,busy:true,execute}}/>);
  fireEvent.change(field,{target:{value:"10"}});submit(field);
  expect(execute).not.toHaveBeenCalled();
  expect(screen.getByRole("button",{name:"Colors Farbstopp hinzufügen"})).toHaveProperty("disabled",true);
});

it("shows readable percentages without rounding unchanged native values",async()=>{
  const user=userEvent.setup(),execute=vi.fn().mockResolvedValue(true);
  const nativeValue={...value,v:{...value.v,colors:[[0,[1,0,0,.4000000059604645]],[1,[0,0,1,1]]]}};
  render(<PropertyField property={{...property,value:nativeValue}} context={{...context,execute}}/>);
  await user.click(screen.getByRole("button",{name:"Verlauf bearbeiten"}));
  expect(screen.getByRole("spinbutton",{name:"Colors Farbalpha"})).toHaveProperty("value","40");
  const position=screen.getByRole("spinbutton",{name:"Colors Farbposition"});fireEvent.change(position,{target:{value:"20"}});submit(position);
  await waitFor(()=>expect(execute).toHaveBeenCalledExactlyOnceWith("prop.set",expect.objectContaining({value:{...nativeValue,v:{...nativeValue.v,colors:[[.2,[1,0,0,.4000000059604645]],[1,[0,0,1,1]]]}}})));
});

it("inserts sampled color stops in open gaps and can remove the selection",async()=>{
  const user=userEvent.setup(),execute=vi.fn().mockResolvedValue(true);
  render(<PropertyField property={property} context={{...context,execute}}/>);
  await user.click(screen.getByRole("button",{name:"Verlauf bearbeiten"}));
  await user.click(screen.getByRole("button",{name:"Colors Farbstopp hinzufügen"}));
  expect(screen.getByLabelText("Colors Stoppfarbe")).toHaveProperty("value","#800080");
  expect(screen.getByRole("spinbutton",{name:"Colors Farbalpha"})).toHaveProperty("value","70");
  await user.click(screen.getByRole("button",{name:"Colors Farbstopp hinzufügen"}));
  const position=screen.getByRole("spinbutton",{name:"Colors Farbposition"});expect(position).toHaveProperty("value","25");
  await user.click(screen.getByRole("button",{name:"Colors Farbstopp entfernen"}));
  submit(position);
  await waitFor(()=>expect(execute).toHaveBeenCalledExactlyOnceWith("prop.set",expect.objectContaining({value:{...value,v:{...value.v,colors:[[0,[1,0,0,.4]],[.5,[.5,0,.5,.7]],[1,[0,0,1,1]]]}}})));
});

it("keeps an inserted stop selected after the engine sorts the committed stops",async()=>{
  const user=userEvent.setup(),execute=vi.fn().mockResolvedValue(true);
  const {rerender}=render(<PropertyField property={property} context={{...context,execute}}/>);
  await user.click(screen.getByRole("button",{name:"Verlauf bearbeiten"}));
  await user.click(screen.getByRole("button",{name:"Colors Farbstopp hinzufügen"}));
  const position=screen.getByRole("spinbutton",{name:"Colors Farbposition"});submit(position);
  await waitFor(()=>expect(execute).toHaveBeenCalledTimes(1));
  rerender(<PropertyField property={{...property,value:{...value,v:{...value.v,colors:[[0,[1,0,0,.4000000059604645]],[.5,[.5,0,.5,.699999988079071]],[1,[0,0,1,1]]]}}}} context={{...context,execute}}/>);
  expect(screen.getByRole("spinbutton",{name:"Colors Farbposition"})).toBe(position);
  expect(position).toHaveProperty("value","50");
  expect(screen.getByRole("spinbutton",{name:"Colors Farbalpha"})).toHaveProperty("value","70");
});
