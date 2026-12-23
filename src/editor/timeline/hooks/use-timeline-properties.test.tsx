import type { PropsWithChildren } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { engineCall } from "../../lib/engine";
import { useTimelineProperties } from "./use-timeline-properties";

vi.mock("../../lib/engine", async (original) => ({ ...await original<typeof import("../../lib/engine")>(), engineCall: vi.fn() }));

it("counts a tree from the editor state as current even after an earlier request", async () => {
  vi.mocked(engineCall).mockResolvedValue({ properties: { uid: 1, path: "", name: "Geladen", children: [] } });
  const client = new QueryClient();
  const wrapper = ({ children }: PropsWithChildren) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  const layer = { id: 7, name: "Title", type: "Text", in: 0, out: 4, start: 0, stretch: 100 };
  const tree = { uid: 1, path: "", name: "Auswahl", children: [] };
  const { result, rerender } = renderHook(({ revision, selected }) => useTimelineProperties({ comp: 1, layer, time: 0, revision, tree: selected ? tree : undefined, duration: 5, frameRate: 30, busy: false, execute: vi.fn() }), { wrapper, initialProps: { revision: 0, selected: false } });
  await waitFor(() => expect(result.current.data?.name).toBe("Geladen"));
  rerender({ revision: 1, selected: true });
  expect(result.current.data?.name).toBe("Auswahl");
  expect(result.current.isPlaceholderData).toBe(false);
});

it("keeps only the current property tree while the playhead moves", async () => {
  vi.mocked(engineCall).mockImplementation(async (_command, params) => ({ properties: { uid: 1, path: "", name: `Zeit ${String(params?.time)}`, children: [] } }));
  const client = new QueryClient();
  const wrapper = ({ children }: PropsWithChildren) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  const layer = { id: 7, name: "Title", type: "Text", in: 0, out: 4, start: 0, stretch: 100 };
  const { result, rerender } = renderHook(({ time }) => useTimelineProperties({ comp: 1, layer, time, revision: 0, duration: 5, frameRate: 30, busy: false, execute: vi.fn() }), { wrapper, initialProps: { time: 0 } });
  for (const time of [1, 2, 3]) {
    rerender({ time });
    await waitFor(() => expect(result.current.data?.name).toBe(`Zeit ${time}`));
  }
  await waitFor(() => expect(client.getQueryCache().getAll()).toHaveLength(1));
});
