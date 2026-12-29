import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { PropertyField } from "./PropertyField";
import { requireSavedTextDrafts } from "../project/text-replace/lib/pending-text-draft";
import { requireSavedPropertyDrafts } from "../keyframes/loop/lib/pending-property-draft";
import type { PropertyContext, PropertyValue } from "./types/properties";

const base: PropertyContext = { comp: 1, layer: 2, time: 1, frameRate: 30, duration: 5, start: 0, stretch: 100, busy: false, execute: async () => true };
const property: PropertyValue = { uid: 3, path: "test", name: "Value", type: "scalar", value: 1, keys: [] };

it("blocks loop reads for a pending numeric Inspector draft without committing it",()=>{
  const execute=vi.fn();render(<div className="editor"><PropertyField property={property} context={{...base,execute}} /></div>);
  const field=screen.getByRole("spinbutton",{name:"Value"});fireEvent.change(field,{target:{value:"2"}});
  expect(()=>requireSavedPropertyDrafts()).toThrow("Offene Eingabe zuerst");expect(execute).not.toHaveBeenCalled();
  fireEvent.keyDown(field,{key:"Escape"});expect(()=>requireSavedPropertyDrafts()).not.toThrow();expect(field).toHaveProperty("value","1");
});

it("blocks content replacement while a real Inspector text draft is pending without saving it", () => {
  const execute=vi.fn();
  render(<div className="editor"><PropertyField property={{...property,path:"text/sourceText",type:"text",value:"Original",document:{text:"Original"}}} context={{...base,execute}} /></div>);
  const field=screen.getByRole("textbox",{name:"Value"});
  expect(()=>requireSavedTextDrafts()).not.toThrow();
  fireEvent.change(field,{target:{value:"Nicht gespeichert"}});
  expect(()=>requireSavedTextDrafts()).toThrow("Texteingabe zuerst");expect(execute).not.toHaveBeenCalled();
  fireEvent.keyDown(field,{key:"Escape"});
  expect(()=>requireSavedTextDrafts()).not.toThrow();expect(field).toHaveProperty("value","Original");
});

it.each([
  ["bool", true, undefined, "Aus", false],
  ["enum", 0, [{ value: 0, label: "Normal" }, { value: 2, label: "Addieren" }], "Addieren", 2],
] as const)("commits a %s selection once without requiring a second Apply action", async (type, value, options, label, expected) => {
  const execute = vi.fn().mockResolvedValue(true);
  const user = userEvent.setup();
  render(<PropertyField property={{ ...property, type, value, options: options ? [...options] : undefined }} context={{ ...base, execute }} />);
  await user.click(screen.getByRole("combobox", { name: "Value" }));
  await user.click(screen.getByRole("option", { name: label }));
  await waitFor(() => expect(execute).toHaveBeenCalledExactlyOnceWith("prop.set", expect.objectContaining({ value: expected })));
  await user.tab();
  expect(execute).toHaveBeenCalledTimes(1);
});

it("edits RGBA components and refuses an unfinished alpha without changing the previous color", async () => {
  const execute = vi.fn().mockResolvedValue(true);
  const user = userEvent.setup();
  render(<PropertyField property={{ ...property, name: "Tint", type: "color", value: [1, .5, 0, 1] }} context={{ ...base, execute }} />);
  const alpha = screen.getByRole("spinbutton", { name: "Tint A" });
  await user.clear(alpha);
  await user.click(screen.getByRole("button", { name: "Tint übernehmen" }));
  expect(await screen.findByRole("alert")).toBeTruthy(); expect(execute).not.toHaveBeenCalled();
  await user.type(alpha, "0.25");
  await user.click(screen.getByRole("button", { name: "Tint übernehmen" }));
  await waitFor(() => expect(execute).toHaveBeenCalledExactlyOnceWith("prop.set", expect.objectContaining({ value: [1, .5, 0, .25] })));
});

it("rejects negative enum values and allows a corrected integer", async () => {
  const execute = vi.fn().mockResolvedValue(true);
  render(<PropertyField property={{ ...property, type: "enum", value: 0 }} context={{ ...base, execute }} />);
  const field = screen.getByRole("spinbutton", { name: "Value" });
  const form = field.closest("form"); if (!form) throw new Error("Missing form");
  fireEvent.change(field, { target: { value: "-1" } }); fireEvent.submit(form);
  expect(await screen.findByRole("alert")).toBeTruthy(); expect(execute).not.toHaveBeenCalled();
  fireEvent.change(field, { target: { value: "3" } }); fireEvent.submit(form);
  await waitFor(() => expect(execute).toHaveBeenCalledExactlyOnceWith("prop.set", expect.objectContaining({ value: 3 })));
});

it("retains malformed complex JSON for correction and reports native validation failures", async () => {
  const execute = vi.fn().mockResolvedValue(false);
  render(<PropertyField property={{ ...property, type: "gradient", value: { stops: [] } }} context={{ ...base, execute }} />);
  const field = screen.getByRole("textbox", { name: "Value" });
  const form = field.closest("form"); if (!form) throw new Error("Missing form");
  fireEvent.change(field, { target: { value: "{" } }); fireEvent.submit(form);
  expect(await screen.findByRole("alert")).toBeTruthy(); expect(field).toHaveProperty("value", "{"); expect(execute).not.toHaveBeenCalled();
  fireEvent.change(field, { target: { value: '{"t":"Gradient","v":{"colors":[[0,[1,0,0,1]],[1,[0,0,1,1]]],"opacities":[]}}' } }); fireEvent.submit(form);
  await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("nicht übernommen"));
  expect(field).toHaveProperty("value", '{"t":"Gradient","v":{"colors":[[0,[1,0,0,1]],[1,[0,0,1,1]]],"opacities":[]}}');
});

it("keeps locked properties readable and prevents writes through submit or keyframe actions", async () => {
  const execute = vi.fn().mockResolvedValue(true);
  const user = userEvent.setup();
  render(<PropertyField property={property} context={{ ...base, busy: true, execute }} />);
  const field = screen.getByRole("spinbutton", { name: "Value" });
  expect(field).toHaveProperty("readOnly", true);
  const form = field.closest("form"); if (!form) throw new Error("Missing form");
  fireEvent.submit(form);
  await user.click(screen.getByRole("button", { name: "Value Keyframe setzen" }));
  expect(execute).not.toHaveBeenCalled();
});

it("names an unknown saved enum value and lets the user replace it with a known option",async()=>{
  const user=userEvent.setup(),execute=vi.fn().mockResolvedValue(true);
  render(<PropertyField property={{...property,type:"enum",value:99,options:[{value:0,label:"Normal"},{value:4,label:"Multiply"}]}} context={{...base,execute}}/>);
  expect(screen.getByRole("combobox",{name:"Value"}).textContent).toContain("Unbekannt (99)");
  await user.click(screen.getByRole("combobox",{name:"Value"}));
  await user.click(screen.getByRole("option",{name:"Multiply"}));
  await waitFor(()=>expect(execute).toHaveBeenCalledExactlyOnceWith("prop.set",expect.objectContaining({value:4})));
});

it("shows a long position rounded and writes the other axes back unchanged", async () => {
  const execute = vi.fn().mockResolvedValue(true);
  const user = userEvent.setup();
  render(<PropertyField property={{ ...property, type: "vec3", value: [183.6241610738255, 540.1234567, 0] }} context={{ ...base, execute }} />);
  const x = screen.getByRole("spinbutton", { name: "Value X" });
  expect(x).toHaveProperty("value", "183.6");
  await user.click(x);
  expect(x).toHaveProperty("value", "183.624");
  await user.tab();
  expect(execute).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "Value Keyframe setzen" }));
  expect(execute).toHaveBeenLastCalledWith("prop.addKey", expect.objectContaining({ value: [183.6241610738255, 540.1234567, 0] }));
  await user.clear(x);
  await user.type(x, "200{Enter}");
  await waitFor(() => expect(execute).toHaveBeenLastCalledWith("prop.set", expect.objectContaining({ value: [200, 540.1234567, 0] })));
});
