import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, expect, it, vi } from "vitest";
import { ColorPanel } from "./ColorPanel";
import type { Snapshot } from "../types/editor";

const mocks = vi.hoisted(() => ({ engineCall: vi.fn(), chooseLut: vi.fn() }));
vi.mock("../lib/engine", () => ({ engineCall: mocks.engineCall }));
vi.mock("./lib/choose-lut", () => ({ chooseLut: mocks.chooseLut }));

type Clip = NonNullable<Snapshot["comp"]>["layers"][number];
const execute = vi.fn();
const onCompare = vi.fn();
const clip = (id: number, options: Partial<Clip> = {}): Clip => ({ id, name: `Clip ${id}`, type: "Footage", in: 0, out: 5, start: 0, stretch: 100, ...options });
const state = (options = {}) => ({ layer: 1, present: true, enabled: true, values: { exposure: 0.5, contrast: 0, saturation: 100 }, animated: [], lut: null, ...options });

beforeEach(() => {
  execute.mockReset().mockResolvedValue(true);
  onCompare.mockReset();
  mocks.engineCall.mockReset().mockResolvedValue(state());
  mocks.chooseLut.mockReset();
});

function setup(layers: Clip[], selectedLayers: number[], playing = false) {
  const comp = { id: 7, name: "Video", width: 1920, height: 1080, duration: 20, frameRate: 30, layers } satisfies NonNullable<Snapshot["comp"]>;
  const project = { path: null, dirty: false, time: 0, selectedLayers, items: [] } satisfies Snapshot["project"];
  render(<QueryClientProvider client={new QueryClient()}>
    <ColorPanel comp={comp} project={project} active playing={playing} revision={1} execute={execute} onCompare={onCompare} />
  </QueryClientProvider>);
  return userEvent.setup();
}

it("shows the clip's values and changes every selected clip", async () => {
  setup([clip(1), clip(2), clip(3, { audioOnly: true })], [1, 2, 3]);
  await waitFor(() => expect(screen.getByRole("slider", { name: "Belichtung" })).toHaveProperty("value", "0.5"));
  expect(screen.getByText("2 Clips")).toBeTruthy();
  fireEvent.change(screen.getByRole("slider", { name: "Kontrast" }), { target: { value: "20" } });
  await waitFor(() => expect(execute).toHaveBeenCalledExactlyOnceWith("color.adjust", expect.objectContaining({ comp: 7, layers: [1, 2], values: { contrast: 20 } })));
});

it("sends only the latest value while an earlier one is still rendering and keeps one undo step", async () => {
  let finish = (_: boolean) => {};
  execute.mockImplementationOnce(() => new Promise<boolean>((resolve) => { finish = resolve; }));
  setup([clip(1)], [1]);
  const slider = screen.getByRole("slider", { name: "Kontrast" });
  await waitFor(() => expect(slider).toHaveProperty("disabled", false));
  for (const value of ["10", "20", "30"]) fireEvent.change(slider, { target: { value } });
  expect(slider).toHaveProperty("value", "30");
  expect(execute).toHaveBeenCalledOnce();
  await act(async () => finish(true));
  await waitFor(() => expect(execute).toHaveBeenCalledTimes(2));
  expect(execute.mock.calls[1][1].values).toEqual({ contrast: 30 });
  expect(execute.mock.calls[1][1].merge).toBe(execute.mock.calls[0][1].merge);
});

it("clamps typed numbers and resets a slider on double click", async () => {
  setup([clip(1)], [1]);
  const exact = screen.getByRole("spinbutton", { name: "Sättigung genau" });
  await waitFor(() => expect(exact).toHaveProperty("disabled", false));
  fireEvent.change(exact, { target: { value: "900" } });
  await waitFor(() => expect(execute).toHaveBeenLastCalledWith("color.adjust", expect.objectContaining({ values: { saturation: 200 } })));
  fireEvent.doubleClick(screen.getByRole("slider", { name: "Belichtung" }));
  await waitFor(() => expect(execute).toHaveBeenLastCalledWith("color.adjust", expect.objectContaining({ values: { exposure: 0 } })));
});

it("says that a hidden clip cannot be corrected", () => {
  setup([clip(1, { switches: { video: false } })], [1]);
  expect(screen.getByText("Dieser Clip ist ausgeblendet.")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "LUT wählen …" })).toBeNull();
});

it("loads, names and removes a LUT and explains a broken file", async () => {
  mocks.chooseLut.mockResolvedValue("C:\\Looks\\Warm.cube");
  execute.mockResolvedValueOnce(false);
  const user = setup([clip(1)], [1]);
  await user.click(await screen.findByRole("button", { name: "LUT wählen …" }));
  expect(execute).toHaveBeenCalledExactlyOnceWith("color.adjust", { comp: 7, layers: [1], lut: "C:\\Looks\\Warm.cube" });
  expect((await screen.findByRole("alert")).textContent).toBe("Diese Datei ist keine lesbare LUT.");
});

it("shows the active LUT with its strength", async () => {
  mocks.engineCall.mockResolvedValue(state({ lut: "/looks/Teal.cube" }));
  const user = setup([clip(1)], [1]);
  expect(await screen.findByRole("button", { name: "Teal" })).toBeTruthy();
  expect(screen.getByRole("slider", { name: "Stärke" })).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "LUT entfernen" }));
  expect(execute).toHaveBeenCalledExactlyOnceWith("color.adjust", { comp: 7, layers: [1], lut: null });
});

it("offers comparing and resetting only when there is a correction", async () => {
  const user = setup([clip(1)], [1]);
  const compare = screen.getByRole("button", { name: "Vorher und nachher" });
  await waitFor(() => expect(compare).toHaveProperty("disabled", false));
  await user.click(compare);
  expect(onCompare).toHaveBeenCalledOnce();
  await user.click(screen.getByRole("button", { name: "Zurücksetzen" }));
  expect(execute).toHaveBeenCalledExactlyOnceWith("color.reset", { comp: 7, layers: [1] });
});

it("explains an empty or locked selection and asks nothing while playing", async () => {
  setup([clip(1, { switches: { locked: true } as Clip["switches"] })], [1]);
  expect(screen.getByText("Dieser Clip ist gesperrt.")).toBeTruthy();
  expect(mocks.engineCall).not.toHaveBeenCalled();
});

it("does not query or accept changes during playback", () => {
  setup([clip(1)], [1], true);
  expect(mocks.engineCall).not.toHaveBeenCalled();
  expect(screen.getByRole("slider", { name: "Belichtung" })).toHaveProperty("disabled", true);
});

it("accepts a typed minus sign", async () => {
  const user = setup([clip(1)], [1]);
  const exact = screen.getByRole("spinbutton", { name: "Kontrast genau" });
  await waitFor(() => expect(exact).toHaveProperty("disabled", false));
  await user.clear(exact);
  await user.type(exact, "-30");
  await waitFor(() => expect(execute.mock.calls.at(-1)?.[1].values).toEqual({ contrast: -30 }));
});

it("keeps a change that arrives while the values are read again", async () => {
  setup([clip(1)], [1]);
  const slider = screen.getByRole("slider", { name: "Kontrast" });
  await waitFor(() => expect(slider).toHaveProperty("disabled", false));
  let answer = (_: unknown) => {};
  mocks.engineCall.mockImplementationOnce(() => new Promise((resolve) => { answer = resolve; }));
  fireEvent.change(slider, { target: { value: "10" } });
  await waitFor(() => expect(mocks.engineCall).toHaveBeenCalledTimes(2));
  fireEvent.change(slider, { target: { value: "40" } });
  await act(async () => answer(state()));
  await waitFor(() => expect(execute.mock.calls.at(-1)?.[1].values).toEqual({ contrast: 40 }));
});
