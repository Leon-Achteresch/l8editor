import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import type { CanvasTrackingPanelProps } from "./types/tracking";
import { CanvasTrackingPanel } from "./CanvasTrackingPanel";
import { viewerLayer } from "./test/fixtures";

it("shows recoverable tracking errors beside the controls", () => {
  const onTrack = vi.fn().mockResolvedValue(false);
  render(<CanvasTrackingPanel pick={{ source: viewerLayer({ id: 2 }), target: viewerLayer(), point: [100, 60] }} sourceName="Video" targetName="Title" time={0} end={4} busy={false} error="Analyse fehlgeschlagen" onTrack={onTrack} onCancel={vi.fn()} />);
  expect(screen.getByRole("alert").textContent).toBe("Analyse fehlgeschlagen");
  fireEvent.click(screen.getByRole("button", { name: "Bewegung übernehmen" }));
  expect(onTrack).toHaveBeenCalledExactlyOnceWith(32);
  fireEvent.change(screen.getByRole("spinbutton", { name: "Größe des Tracking-Details" }), { target: { value: "" } });
  expect(screen.getByRole("spinbutton", { name: "Größe des Tracking-Details" })).toHaveProperty("value", "");
  expect(screen.getByRole("button", { name: "Bewegung übernehmen" })).toHaveProperty("disabled", true);
});

it("keeps Cancel and Escape available during the running analysis",()=>{
  const onCancel=vi.fn();
  render(<CanvasTrackingPanel pick={{source:viewerLayer({id:2}),target:viewerLayer(),point:[100,60]}} sourceName="Video" targetName="Title" time={0} end={4} busy={true} onTrack={vi.fn()} onCancel={onCancel}/>);
  const cancel=screen.getByRole("button",{name:"Abbrechen"});expect(cancel).toHaveProperty("disabled",false);
  fireEvent.click(cancel);fireEvent.keyDown(screen.getByRole("form",{name:"Bewegung verfolgen"}),{key:"Escape"});expect(onCancel).toHaveBeenCalledTimes(2);
});

it("respects IME, held and modified Escape and explains an acknowledged cancellation",()=>{
  const onCancel=vi.fn();
  const props:CanvasTrackingPanelProps={pick:{source:viewerLayer({id:2}),target:viewerLayer(),point:[100,60]},sourceName:"Video",targetName:"Title",time:0,end:4,busy:true,onTrack:vi.fn().mockResolvedValue(true),onCancel};
  const {rerender}=render(<CanvasTrackingPanel {...props}/>);
  const form=screen.getByRole("form",{name:"Bewegung verfolgen"});
  fireEvent.keyDown(form,{key:"Escape",isComposing:true});fireEvent.keyDown(form,{key:"Escape",repeat:true});fireEvent.keyDown(form,{key:"Escape",ctrlKey:true});expect(onCancel).not.toHaveBeenCalled();
  rerender(<CanvasTrackingPanel {...props} cancelling/>);
  expect(screen.getByRole("status").textContent).toBe("Wird abgebrochen …");
  expect(screen.getByRole("button",{name:"Abbrechen"})).toHaveProperty("disabled",true);
  fireEvent.keyDown(form,{key:"Escape"});expect(onCancel).not.toHaveBeenCalled();
});
