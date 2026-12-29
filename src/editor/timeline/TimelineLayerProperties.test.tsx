import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { engineCall } from "../lib/engine";
import { TimelineLayerProperties } from "./TimelineLayerProperties";
import type { PropertyGroup } from "../inspector/types/properties";

vi.mock("../lib/engine", async (original) => ({ ...await original<typeof import("../lib/engine")>(), engineCall: vi.fn() }));

const tree: PropertyGroup = { uid: 1, path: "", name: "Layer", children: [
  { uid: 2, path: "transform/opacity", name: "Opacity", type: "scalar", value: 80, keys: [] },
] };
const layer = { id: 7, name: "Title", type: "Text", in: 0, out: 5, start: 0, stretch: 100 };

it("lets a started number be finished while the properties are loaded again", async () => {
  vi.mocked(engineCall).mockResolvedValueOnce({ properties: tree });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const props = { layer, comp: 1, time: 0, duration: 5, frameRate: 30, busy: false, revision: 0, execute: vi.fn().mockResolvedValue(true) };
  const { rerender } = render(<QueryClientProvider client={client}><TimelineLayerProperties {...props} /></QueryClientProvider>);
  const input = await screen.findByRole("spinbutton", { name: "Deckkraft" });
  fireEvent.change(input, { target: { value: "9" } });
  vi.mocked(engineCall).mockImplementationOnce(() => new Promise(() => {}));
  rerender(<QueryClientProvider client={client}><TimelineLayerProperties {...props} revision={1} /></QueryClientProvider>);
  expect(input).toHaveProperty("readOnly", false);
  fireEvent.change(input, { target: { value: "90" } });
  fireEvent.blur(input);
  expect(props.execute).toHaveBeenCalledExactlyOnceWith("prop.set", expect.objectContaining({ value: 90 }));
  client.clear();
});

it("keeps properties mounted during a seek and prevents editing stale values", async () => {
  vi.mocked(engineCall).mockResolvedValueOnce({ properties: tree });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const props = { layer, comp: 1, time: 0, duration: 5, frameRate: 30, busy: false, revision: 0, execute: vi.fn() };
  const { rerender } = render(<QueryClientProvider client={client}><TimelineLayerProperties {...props} /></QueryClientProvider>);
  const input = await screen.findByRole("spinbutton", { name: "Deckkraft" });
  let resolve: (value: unknown) => void = () => { throw new Error("Missing pending query"); };
  vi.mocked(engineCall).mockImplementationOnce(() => new Promise((done) => { resolve = done; }));
  rerender(<QueryClientProvider client={client}><TimelineLayerProperties {...props} time={1} /></QueryClientProvider>);
  expect(screen.getByRole("spinbutton", { name: "Deckkraft" })).toBe(input);
  expect(input).toHaveProperty("readOnly", true);
  expect(screen.queryByText("Eigenschaften werden geladen …")).toBeNull();
  await act(async () => { resolve({ properties: { ...tree, children: [{ ...tree.children[0], value: 60 }] } }); });
  await waitFor(() => expect(input).toHaveProperty("value", "60"));
  expect(input).toHaveProperty("readOnly", false);
  expect(props.execute).not.toHaveBeenCalled();
  client.clear();
});

it("waits for the layers view and fetches only the latest frame when it becomes visible", async () => {
  vi.mocked(engineCall).mockReset().mockResolvedValue({ properties: tree });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const props = { layer, comp: 1, duration: 5, frameRate: 30, busy: false, execute: vi.fn() };
  const view = (time: number, active: boolean) => <QueryClientProvider client={client}>
    <TimelineLayerProperties {...props} time={time} revision={time} active={active} />
  </QueryClientProvider>;
  const { rerender } = render(view(0, true));
  await screen.findByRole("spinbutton", { name: "Deckkraft" });
  rerender(view(1, false));
  rerender(view(2, false));
  await act(async () => { await client.invalidateQueries({ queryKey: ["engine", "timeline-properties"] }); });
  expect(engineCall).toHaveBeenCalledTimes(1);
  rerender(view(2, true));
  await waitFor(() => expect(engineCall).toHaveBeenCalledTimes(2));
  expect(engineCall).toHaveBeenLastCalledWith("layer.tree", { comp: 1, layer: layer.id, time: 2 });
  client.clear();
});
