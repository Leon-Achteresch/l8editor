import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { engineCall } from "../lib/engine";
import { TimelineLayerProperties } from "./TimelineLayerProperties";
import type { PropertyGroup } from "../inspector/types/properties";

vi.mock("../lib/engine", async (original) => ({ ...await original<typeof import("../lib/engine")>(), engineCall: vi.fn() }));

const tree: PropertyGroup = { uid: 1, path: "", name: "Layer", children: [
  { uid: 2, path: "transform/opacity", name: "Opacity", type: "scalar", value: 80, keys: [] },
] };
const layer = { id: 7, name: "Title", type: "Text", in: 0, out: 5, start: 0, stretch: 100 };

it("keeps properties mounted during a seek and prevents editing stale values", async () => {
  vi.mocked(engineCall).mockResolvedValueOnce({ properties: tree });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const props = { layer, comp: 1, time: 0, duration: 5, frameRate: 30, busy: false, revision: 0, execute: vi.fn() };
  const { rerender } = render(<QueryClientProvider client={client}><TimelineLayerProperties {...props} /></QueryClientProvider>);
  const input = await screen.findByRole("spinbutton", { name: "Opacity" });
  let resolve: (value: unknown) => void = () => { throw new Error("Missing pending query"); };
  vi.mocked(engineCall).mockImplementationOnce(() => new Promise((done) => { resolve = done; }));
  rerender(<QueryClientProvider client={client}><TimelineLayerProperties {...props} time={1} /></QueryClientProvider>);
  expect(screen.getByRole("spinbutton", { name: "Opacity" })).toBe(input);
  expect(input).toHaveProperty("readOnly", true);
  expect(screen.queryByText("Eigenschaften werden geladen …")).toBeNull();
  await act(async () => { resolve({ properties: { ...tree, children: [{ ...tree.children[0], value: 60 }] } }); });
  await waitFor(() => expect(input).toHaveProperty("value", "60"));
  expect(input).toHaveProperty("readOnly", false);
  expect(props.execute).not.toHaveBeenCalled();
  client.clear();
});
