import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { KeyframeStrip } from "./KeyframeStrip";
import type { PropertyContext, PropertyValue } from "../inspector/types/properties";

const property:PropertyValue={uid:8,path:"transform/position",name:"Position",type:"vec2",value:[0,0],keys:Array.from({length:1200},(_,index)=>({time:index/30,value:[index,0],in:"Linear",out:"Linear"}))};
const context:PropertyContext={comp:1,layer:2,time:0,frameRate:30,duration:40,start:0,stretch:100,busy:false,execute:async()=>true};

it("bounds dense controls while keeping distant keyframes reachable and editable",async()=>{
  const user=userEvent.setup(),execute=vi.fn().mockResolvedValue(true);
  const {container}=render(<KeyframeStrip property={property} context={{...context,execute}}/>);
  expect(container.querySelectorAll("button").length).toBeLessThan(400);
  expect(container.querySelectorAll(".keyframe-row")).toHaveLength(0);
  await user.click(screen.getByRole("button",{name:"1200 Keyframes bearbeiten"}));
  expect(container.querySelectorAll(".keyframe-row").length).toBeLessThanOrEqual(100);
  const page=screen.getByRole("spinbutton",{name:"Position Keyframe-Seite"});fireEvent.change(page,{target:{value:"12"}});
  await user.click(screen.getByRole("button",{name:"Position Keyframe bei 39.967 Sekunden löschen"}));
  await waitFor(()=>expect(execute).toHaveBeenCalledExactlyOnceWith("engine.batch",expect.objectContaining({steps:[expect.objectContaining({command:"keys.select",params:expect.objectContaining({keys:[{layer:2,prop:"transform/position",time:1199/30}],timeBase:"layer"})}),{command:"keys.delete",params:{}}]})));
});

it("navigates dense keys by keyboard without losing focus during a pending update",async()=>{
  let finish:(value:boolean)=>void=()=>{};
  const execute=vi.fn(()=>new Promise<boolean>(resolve=>{finish=resolve;}));
  const {rerender}=render(<KeyframeStrip property={property} context={{...context,execute}}/>);
  const slider=screen.getByRole("slider",{name:"Position Keyframe auswählen"});slider.focus();
  fireEvent.keyDown(slider,{key:"End"});
  expect(execute).toHaveBeenCalledExactlyOnceWith("engine.batch",expect.objectContaining({steps:[expect.objectContaining({params:expect.objectContaining({keys:[{layer:2,prop:"transform/position",time:1199/30}]})}),{command:"time.set",params:{comp:1,time:1199/30}}]}));
  expect(document.activeElement).toBe(slider);expect(slider).not.toHaveProperty("disabled",true);
  fireEvent.keyDown(slider,{key:"Home"});expect(execute).toHaveBeenCalledTimes(1);
  rerender(<KeyframeStrip property={property} context={{...context,execute,busy:true}}/>);expect(document.activeElement).toBe(slider);
  await act(async()=>{finish(true);});await waitFor(()=>expect(slider.getAttribute("aria-disabled")).toBe("true"));
  rerender(<KeyframeStrip property={property} context={{...context,execute,time:1199/30}}/>);
  await waitFor(()=>expect(slider.getAttribute("aria-valuetext")).toContain("1200 von 1200"));
});

it("maps reversed layers and Shift selection to the original layer-time key",async()=>{
  const execute=vi.fn().mockResolvedValue(true);
  render(<KeyframeStrip property={property} context={{...context,execute,start:40,stretch:-100,time:40,duration:41}}/>);
  fireEvent.keyDown(screen.getByRole("slider",{name:"Position Keyframe auswählen"}),{key:"Home",shiftKey:true});
  await waitFor(()=>expect(execute).toHaveBeenCalledExactlyOnceWith("engine.batch",expect.objectContaining({steps:[expect.objectContaining({params:expect.objectContaining({keys:[{layer:2,prop:"transform/position",time:1199/30}],toggle:true})}),{command:"time.set",params:{comp:1,time:40-1199/30}}]})));
});

it("resets invalid page drafts, clamps after deletion and isolates another layer",async()=>{
  const user=userEvent.setup();const {rerender}=render(<KeyframeStrip property={property} context={context}/>);
  await user.click(screen.getByRole("button",{name:"1200 Keyframes bearbeiten"}));
  const page=screen.getByRole("spinbutton",{name:"Position Keyframe-Seite"});
  fireEvent.change(page,{target:{value:"12"}});fireEvent.change(page,{target:{value:"0"}});expect(page.getAttribute("aria-invalid")).toBe("true");fireEvent.keyDown(page,{key:"Escape"});expect(page).toHaveProperty("value","12");
  fireEvent.change(page,{target:{value:""}});fireEvent.blur(page);expect(page).toHaveProperty("value","12");
  rerender(<KeyframeStrip property={{...property,keys:property.keys.slice(0,1100)}} context={context}/>);expect(page).toHaveProperty("value","11");
  rerender(<KeyframeStrip property={{...property,keys:property.keys.slice(0,300)}} context={{...context,layer:3}}/>);expect(page).toHaveProperty("value","1");
});

it("keeps outside-composition keys editable in the list while disabling timeline navigation",async()=>{
  const user=userEvent.setup(),execute=vi.fn().mockResolvedValue(true);
  render(<KeyframeStrip property={{...property,keys:property.keys.map(key=>({...key,time:key.time+100}))}} context={{...context,execute}}/>);
  expect(screen.getByRole("slider",{name:"Position Keyframe auswählen"})).toHaveProperty("disabled",true);
  await user.click(screen.getByRole("button",{name:"1200 Keyframes bearbeiten"}));
  await user.click(screen.getByRole("button",{name:"Position Keyframe bei 100.000 Sekunden löschen"}));
  expect(execute).toHaveBeenCalledWith("engine.batch",expect.objectContaining({steps:[expect.objectContaining({params:expect.objectContaining({keys:[{layer:2,prop:"transform/position",time:100}]})}),{command:"keys.delete",params:{}}]}));
});

it("cancels pointer previews with Escape and ignores secondary-button releases",()=>{
  const execute=vi.fn().mockResolvedValue(true);render(<KeyframeStrip property={property} context={{...context,execute}}/>);
  const slider=screen.getByRole("slider",{name:"Position Keyframe auswählen"});
  fireEvent.pointerDown(slider,{button:0});fireEvent.change(slider,{target:{value:"20"}});
  fireEvent.keyDown(slider,{key:"Escape"});fireEvent.pointerUp(slider,{button:0});expect(execute).not.toHaveBeenCalled();
  fireEvent.pointerUp(slider,{button:2});expect(execute).not.toHaveBeenCalled();
});

it("commits a pointer choice only on release and keeps Shift multi-selection",async()=>{
  const execute=vi.fn().mockResolvedValue(true);render(<KeyframeStrip property={property} context={{...context,execute}}/>);
  const slider=screen.getByRole("slider",{name:"Position Keyframe auswählen"});
  fireEvent.pointerDown(slider,{button:0});fireEvent.change(slider,{target:{value:"20"}});expect(execute).not.toHaveBeenCalled();
  fireEvent.pointerUp(slider,{button:0,shiftKey:true});
  await waitFor(()=>expect(execute).toHaveBeenCalledExactlyOnceWith("engine.batch",expect.objectContaining({steps:[expect.objectContaining({params:expect.objectContaining({keys:[{layer:2,prop:"transform/position",time:20}],toggle:true})}),{command:"time.set",params:{comp:1,time:20}}]})));
});

it("supports assistive range changes between widely spaced keys",async()=>{
  const execute=vi.fn().mockResolvedValue(true);
  const spaced={...property,keys:property.keys.slice(0,300).map((key,index)=>({...key,time:index*10}))};
  render(<KeyframeStrip property={spaced} context={{...context,duration:3000,execute}}/>);
  fireEvent.change(screen.getByRole("slider",{name:"Position Keyframe auswählen"}),{target:{value:String(1/30)}});
  await waitFor(()=>expect(execute).toHaveBeenCalledExactlyOnceWith("engine.batch",expect.objectContaining({steps:[expect.objectContaining({params:expect.objectContaining({keys:[{layer:2,prop:"transform/position",time:10}]})}),{command:"time.set",params:{comp:1,time:10}}]})));
});

it("follows an actual playhead change to the key's page and marks selected rows",async()=>{
  const user=userEvent.setup(),{rerender}=render(<KeyframeStrip property={property} context={context}/>);
  await user.click(screen.getByRole("button",{name:"1200 Keyframes bearbeiten"}));
  const page=screen.getByRole("spinbutton",{name:"Position Keyframe-Seite"});expect(page).toHaveProperty("value","1");
  rerender(<KeyframeStrip property={property} context={{...context,time:39,selectedKeys:[{layer:2,prop:8,time:39}]}}/>);
  expect(page).toHaveProperty("value","12");
  expect(screen.getByText(/39.000 s/,{selector:".keyframe-row > span"}).closest('.keyframe-row')?.getAttribute('data-selected')).toBe('true');
});
