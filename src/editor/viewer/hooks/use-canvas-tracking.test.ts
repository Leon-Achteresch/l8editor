import type { ExecuteCommand } from "../../inspector/types/properties";
import { cancelTracking } from "../lib/tracking-cancellation";
import { act, fireEvent, renderHook } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { useCanvasTracking } from "./use-canvas-tracking";
import { viewerLayer } from "../test/fixtures";

vi.mock("../lib/tracking-cancellation", () => ({ cancelTracking: vi.fn().mockResolvedValue(true) }));

const comp = { id: 10, name: "Tracking", width: 320, height: 180, frameRate: 30, duration: 5, layers: [
  { id: 1, name: "Target", type: "Text", in: 0, out: 5, start: 0, stretch: 100 },
  { id: 2, name: "Source", type: "Footage", in: 0, out: 5, start: 0, stretch: 100 },
] };
const layers = [viewerLayer(), viewerLayer({ id: 2 })];

it("discards picked points when their composition, selection or lock changes", async () => {
  const execute = vi.fn().mockResolvedValue(true);
  const initialProps = { comp, layers, selected: [1], time: 0, busy: false, execute };
  const view = renderHook(useCanvasTracking, { initialProps });
  act(() => view.result.current.choosePoint([100, 60]));
  expect(view.result.current.pick).not.toBeNull();
  view.rerender({ ...initialProps, comp: { ...comp, id: 11 } });
  expect(view.result.current.pick).toBeNull();
  await act(async () => { expect(await view.result.current.track(32)).toBe(false); });
  expect(execute).not.toHaveBeenCalled();
  act(() => view.result.current.choosePoint([100, 60]));
  view.rerender({ ...initialProps, selected: [2] });
  expect(view.result.current.pick).toBeNull();
  view.rerender(initialProps);
  act(() => view.result.current.choosePoint([100, 60]));
  view.rerender({ ...initialProps, layers: [viewerLayer({ locked: true, editable: false }), layers[1]] });
  expect(view.result.current.pick).toBeNull();
});

it("locks an analysis until completion and exposes errors without rejecting the form handler", async () => {
  let fail: (reason: Error) => void = () => {};
  const execute = vi.fn(() => new Promise<boolean>((_resolve, reject) => { fail = reject; }));
  const { result } = renderHook(() => useCanvasTracking({ comp, layers, selected: [1], time: 0, busy: false, execute }));
  act(() => result.current.choosePoint([100, 60]));
  let first: Promise<boolean> = Promise.resolve(false);
  act(() => { first = result.current.track(32); void result.current.track(32); });
  expect(execute).toHaveBeenCalledOnce();
  await act(async () => { fail(new Error("Analyse fehlgeschlagen")); expect(await first).toBe(false); });
  expect(result.current.error).toBe("Analyse fehlgeschlagen");
  expect(result.current.pending).toBe(false);
  expect(result.current.pick).not.toBeNull();
});

it.each([true, false])("does not accept an old analysis result after a time A/B/A switch: %s", async (success) => {
  let finish: (value: boolean) => void = () => {};
  const execute = vi.fn(() => new Promise<boolean>((resolve) => { finish = resolve; }));
  const initialProps = { comp, layers, selected: [1], time: 0, busy: false, execute };
  const view = renderHook(useCanvasTracking, { initialProps });
  act(() => view.result.current.choosePoint([100, 60]));
  let analysis: Promise<boolean> = Promise.resolve(false);
  act(() => { analysis = view.result.current.track(32); });
  view.rerender({ ...initialProps, time: 1 });
  view.rerender(initialProps);
  await act(async () => { finish(success); expect(await analysis).toBe(false); });
  expect(view.result.current.error).toBeNull();
  expect(view.result.current.pending).toBe(false);
});

it("sends one request-scoped cancellation and waits for the actual rollback before closing",async()=>{
  let finish:(value:boolean)=>void=()=>{};
  const execute=vi.fn<ExecuteCommand>(()=>new Promise<boolean>(resolve=>{finish=resolve;}));
  const {result}=renderHook(()=>useCanvasTracking({comp,layers,selected:[1],time:0,busy:false,execute}));
  act(()=>result.current.choosePoint([100,60]));let operation:Promise<boolean>=Promise.resolve(true);
  act(()=>{operation=result.current.track(32);});
  const id=execute.mock.calls[0]?.[1]?.cancellationId;
  expect(typeof id).toBe("string");
  await act(async()=>{result.current.cancel();result.current.cancel();await Promise.resolve();});
  expect(cancelTracking).toHaveBeenCalledExactlyOnceWith(id);
  expect(result.current.pending).toBe(true);expect(result.current.cancelling).toBe(true);expect(result.current.pick).not.toBeNull();
  await act(async()=>{finish(false);expect(await operation).toBe(false);});
  expect(result.current.pick).toBeNull();expect(result.current.pending).toBe(false);expect(result.current.error).toBeNull();
});

it("offers cancellation retry after a transport failure and keeps a late successful result successful",async()=>{
  vi.mocked(cancelTracking).mockRejectedValueOnce(new Error("Transport"));
  let finish:(value:boolean)=>void=()=>{};
  const execute=vi.fn<ExecuteCommand>(()=>new Promise<boolean>(resolve=>{finish=resolve;}));
  const {result}=renderHook(()=>useCanvasTracking({comp,layers,selected:[1],time:0,busy:false,execute}));
  act(()=>result.current.choosePoint([100,60]));let operation:Promise<boolean>=Promise.resolve(false);
  act(()=>{operation=result.current.track(32);});
  await act(async()=>{result.current.cancel();await Promise.resolve();});
  expect(result.current.error).toContain("Erneut versuchen");expect(result.current.cancelling).toBe(false);expect(result.current.pending).toBe(true);
  await act(async()=>{result.current.cancel();await Promise.resolve();});
  await act(async()=>{finish(true);expect(await operation).toBe(true);});
  expect(result.current.error).toBeNull();expect(result.current.pick).toBeNull();
});

it("requests cancellation when its editor is unmounted",()=>{
  const execute=vi.fn<ExecuteCommand>(()=>new Promise<boolean>(()=>{}));
  const {result,unmount}=renderHook(()=>useCanvasTracking({comp,layers,selected:[1],time:0,busy:false,execute}));
  act(()=>result.current.choosePoint([100,60]));act(()=>{void result.current.track(32);});
  const id=execute.mock.calls[0]?.[1]?.cancellationId;unmount();
  expect(cancelTracking).toHaveBeenCalledWith(id);
});

it("cancels with Escape outside the form while respecting modal, composing and repeat events",async()=>{
  let finish:(value:boolean)=>void=()=>{};
  const execute=vi.fn<ExecuteCommand>(()=>new Promise<boolean>(resolve=>{finish=resolve;}));
  const {result}=renderHook(()=>useCanvasTracking({comp,layers,selected:[1],time:0,busy:false,execute}));
  act(()=>result.current.choosePoint([100,60]));let operation:Promise<boolean>=Promise.resolve(true);
  act(()=>{operation=result.current.track(32);});
  const dialog=document.createElement("div");dialog.setAttribute("role","dialog");document.body.append(dialog);
  fireEvent.keyDown(document.body,{key:"Escape"});dialog.remove();
  fireEvent.keyDown(document.body,{key:"Escape",isComposing:true});
  fireEvent.keyDown(document.body,{key:"Escape",repeat:true});
  expect(cancelTracking).not.toHaveBeenCalled();
  await act(async()=>{fireEvent.keyDown(document.body,{key:"Escape"});await Promise.resolve();});
  expect(cancelTracking).toHaveBeenCalledTimes(1);
  await act(async()=>{finish(false);await operation;});
  fireEvent.keyDown(document.body,{key:"Escape"});expect(cancelTracking).toHaveBeenCalledTimes(1);
});

it("keeps an already completed analysis successful after a late cancellation acknowledgement",async()=>{
  vi.mocked(cancelTracking).mockResolvedValueOnce(false);
  let finish:(value:boolean)=>void=()=>{};
  const execute=vi.fn<ExecuteCommand>(()=>new Promise<boolean>(resolve=>{finish=resolve;}));
  const {result}=renderHook(()=>useCanvasTracking({comp,layers,selected:[1],time:0,busy:false,execute}));
  act(()=>result.current.choosePoint([100,60]));let operation:Promise<boolean>=Promise.resolve(false);
  act(()=>{operation=result.current.track(32);});
  await act(async()=>{result.current.cancel();await Promise.resolve();});
  await act(async()=>{finish(true);expect(await operation).toBe(true);});
  expect(result.current.error).toBeNull();expect(result.current.pick).toBeNull();expect(result.current.pending).toBe(false);
});
