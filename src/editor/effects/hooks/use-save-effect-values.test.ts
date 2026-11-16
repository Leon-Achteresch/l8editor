import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { save } from "@tauri-apps/plugin-dialog";
import { engineCall } from "../../lib/engine";
import { useSaveEffectValues } from "./use-save-effect-values";
import { effectValuesFileName, savedEffectValuesSchema } from "../lib/effect-values";
import type { EffectActionsProps } from "../types/effect-actions";

vi.mock("../../lib/engine", () => ({ engineCall: vi.fn() }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ save: vi.fn() }));
afterEach(() => vi.resetAllMocks());
const props: EffectActionsProps = { effect: { uid: 9, name: "My blur" }, context: { comp:1, layer:2, time:1.5, frameRate:30, duration:5, start:0, stretch:100, busy:false, projectGeneration:1, execute:vi.fn() } };
const source = { comp:1, layer:2, effect:9, revision:7, name:"My blur" };
function setup() { return renderHook((next: EffectActionsProps) => useSaveEffectValues(next), { initialProps: props }); }

it("saves explicit effect pre-expression values with the validated source revision and chosen file", async () => {
  vi.mocked(engineCall).mockResolvedValueOnce(source).mockResolvedValueOnce({ path:"/tmp/Soft.ecpreset", name:"Soft", registered:true, warning:null });
  vi.mocked(save).mockResolvedValue("/tmp/Soft.ecpreset");
  const { result } = setup();
  await act(() => result.current.saveValues());
  expect(engineCall).toHaveBeenNthCalledWith(1, "anim.effectPresetContext", {comp:1,layer:2,effect:9});
  expect(save).toHaveBeenCalledWith(expect.objectContaining({ defaultPath:"My blur.ecpreset" }));
  expect(engineCall).toHaveBeenNthCalledWith(2,"anim.saveEffectValues",{comp:1,layer:2,effect:9,time:1.5,path:"/tmp/Soft.ecpreset",expectedRevision:7});
  expect(props.context.execute).not.toHaveBeenCalled();
  expect(result.current.feedback?.message).toContain("Soft gespeichert");
});

it("treats cancellation as no save and reports native/query errors", async () => {
  vi.mocked(engineCall).mockResolvedValueOnce(source);
  vi.mocked(save).mockResolvedValue(null);
  const { result } = setup();
  await act(() => result.current.saveValues());
  expect(engineCall).toHaveBeenCalledTimes(1); expect(result.current.feedback).toBeNull();
  vi.mocked(engineCall).mockRejectedValueOnce(new Error("Preset cannot be read"));
  await act(() => result.current.saveValues());
  expect(result.current.feedback?.message).toBe("Preset cannot be read");
});

it.each(["project", "layer", "effect", "time", "unmount"])("abandons a pending dialog after %s changes and hides old feedback", async (change) => {
  let finish: (value:string) => void = () => {};
  vi.mocked(engineCall).mockResolvedValue(source);
  vi.mocked(save).mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
  const { result, rerender, unmount } = setup();
  let action: Promise<void>;
  act(() => { action = result.current.saveValues(); });
  await waitFor(() => expect(save).toHaveBeenCalledOnce());
  if (change === "unmount") unmount();
  else rerender({ ...props, effect: { ...props.effect, uid: change === "effect" ? 12 : 9 }, context:{...props.context, projectGeneration:change === "project" ? 2 : 1, layer:change === "layer" ? 3 : 2, time:change === "time" ? 2 : 1.5} });
  await act(async () => { finish("/tmp/Soft.ecpreset"); await action; });
  expect(engineCall).toHaveBeenCalledTimes(1);
  expect(result.current.feedback).toBeNull();
});

it("displays failed durable registration honestly and validates unexpected native responses", async () => {
  vi.mocked(engineCall).mockResolvedValueOnce(source).mockResolvedValueOnce({path:"/tmp/Soft.ecpreset",name:"Soft",registered:false,warning:"Datei gespeichert; Bibliothek nur in dieser Sitzung."});
  vi.mocked(save).mockResolvedValue("/tmp/Soft.ecpreset");
  const { result } = setup(); await act(() => result.current.saveValues());
  expect(result.current.feedback?.error).toBe(true);
  expect(result.current.feedback?.message).toContain("nur in dieser Sitzung");
  expect(savedEffectValuesSchema.safeParse({path:"/tmp/x",name:"x",registered:false,warning:null}).success).toBe(false);
  expect(effectValuesFileName(" /bad:name\\ " )).toBe("_bad_name_.ecpreset");
});
