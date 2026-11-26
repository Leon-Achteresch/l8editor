import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { engineCall } from "../lib/engine";
import { ProjectThumbnail } from "./ProjectThumbnail";
import { ProjectThumbnailProvider } from "./ProjectThumbnailProvider";

vi.mock("../lib/engine", async original => ({ ...await original<typeof import("../lib/engine")>(), engineCall: vi.fn() }));
const item = { id: 1, name: "Main", type: "Composition" };

it("updates both shared thumbnails after an edit while preserving their previous image during loading", async () => {
  const call = vi.mocked(engineCall).mockReset();
  call.mockResolvedValueOnce({ src: "data:image/png;base64,old", time: 0 });
  const client = new QueryClient();
  const view = (revision: number) => <QueryClientProvider client={client}><ProjectThumbnailProvider generation={1} revision={revision}>
    <ProjectThumbnail item={item} /><ProjectThumbnail item={item} />
  </ProjectThumbnailProvider></QueryClientProvider>;
  const { rerender } = render(view(0));
  await waitFor(() => expect(screen.getAllByRole("img")).toHaveLength(2));
  expect(call).toHaveBeenCalledTimes(1);
  const images = screen.getAllByRole("img");
  let finish = (_frame: { src: string; time: number }) => {};
  call.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  rerender(view(1));
  await waitFor(() => expect(call).toHaveBeenCalledTimes(2));
  expect(screen.getAllByRole("img")).toEqual(images);
  expect(images[0]).toHaveProperty("src", "data:image/png;base64,old");
  await act(async () => { finish({ src: "data:image/png;base64,new", time: 0 }); });
  await waitFor(() => expect(images[0]).toHaveProperty("src", "data:image/png;base64,new"));
  expect(images[1]).toHaveProperty("src", "data:image/png;base64,new");
  rerender(view(1));
  expect(call).toHaveBeenCalledTimes(2);
});

it("does not expose a previous project's image when IDs and metadata are identical", async () => {
  const call = vi.mocked(engineCall).mockReset();
  call.mockResolvedValueOnce({ src: "data:image/png;base64,first-project", time: 0 });
  const client = new QueryClient();
  const view = (generation: number) => <QueryClientProvider client={client}><ProjectThumbnailProvider generation={generation} revision={0}>
    <ProjectThumbnail item={item} />
  </ProjectThumbnailProvider></QueryClientProvider>;
  const { rerender } = render(view(1));
  expect(await screen.findByRole("img")).toHaveProperty("src", "data:image/png;base64,first-project");
  let finish = (_frame: { src: string; time: number }) => {};
  call.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  rerender(view(2));
  expect(screen.queryByRole("img")).toBeNull();
  await act(async () => { finish({ src: "data:image/png;base64,second-project", time: 0 }); });
  expect(await screen.findByRole("img")).toHaveProperty("src", "data:image/png;base64,second-project");
});


it("ignores a late thumbnail response after a newer edit", async () => {
  const call = vi.mocked(engineCall).mockReset();
  call.mockResolvedValueOnce({ src: "data:image/png;base64,initial", time: 0 });
  const client = new QueryClient();
  const view = (revision: number) => <QueryClientProvider client={client}><ProjectThumbnailProvider generation={1} revision={revision}>
    <ProjectThumbnail item={item} />
  </ProjectThumbnailProvider></QueryClientProvider>;
  const { rerender } = render(view(0));
  await screen.findByRole("img");
  let oldReply = (_frame: { src: string; time: number }) => {};
  let newReply = (_frame: { src: string; time: number }) => {};
  call.mockImplementationOnce(() => new Promise(resolve => { oldReply = resolve; }));
  call.mockImplementationOnce(() => new Promise(resolve => { newReply = resolve; }));
  rerender(view(1)); await waitFor(() => expect(call).toHaveBeenCalledTimes(2));
  rerender(view(2)); await waitFor(() => expect(call).toHaveBeenCalledTimes(3));
  await act(async () => { newReply({ src: "data:image/png;base64,newest", time: 0 }); });
  await waitFor(() => expect(screen.getByRole("img")).toHaveProperty("src", "data:image/png;base64,newest"));
  await act(async () => { oldReply({ src: "data:image/png;base64,obsolete", time: 0 }); });
  expect(screen.getByRole("img")).toHaveProperty("src", "data:image/png;base64,newest");
});

it("renders thumbnails once after a burst of edits", async () => {
  const call = vi.mocked(engineCall).mockReset();
  call.mockResolvedValue({ src: "data:image/png;base64,frame", time: 0 });
  const client = new QueryClient();
  const view = (revision: number) => <QueryClientProvider client={client}><ProjectThumbnailProvider generation={1} revision={revision}>
    <ProjectThumbnail item={item} />
  </ProjectThumbnailProvider></QueryClientProvider>;
  const { rerender } = render(view(0));
  await screen.findByRole("img");
  for (const revision of [1, 2, 3, 4]) rerender(view(revision));
  await waitFor(() => expect(call).toHaveBeenCalledTimes(2));
  await new Promise(resolve => setTimeout(resolve, 500));
  expect(call).toHaveBeenCalledTimes(2);
});

it("refreshes thumbnails at least every two seconds during continuous edits", async () => {
  const call = vi.mocked(engineCall).mockReset();
  call.mockResolvedValue({ src: "data:image/png;base64,frame", time: 0 });
  const client = new QueryClient();
  const view = (revision: number) => <QueryClientProvider client={client}><ProjectThumbnailProvider generation={1} revision={revision}>
    <ProjectThumbnail item={item} />
  </ProjectThumbnailProvider></QueryClientProvider>;
  const { rerender } = render(view(0));
  await screen.findByRole("img");
  vi.useFakeTimers();
  for (let revision = 1; revision <= 8; revision++) {
    rerender(view(revision));
    await act(async () => { await vi.advanceTimersByTimeAsync(300); });
  }
  expect(call).toHaveBeenCalledTimes(2);
});

it("reuses a recent thumbnail across filtering and selection and refreshes a hidden edit on return", async () => {
  let frame = "first";
  const call = vi.mocked(engineCall).mockReset().mockImplementation(async () => ({ src: `data:image/png;base64,${frame}`, time: 0 }));
  const client = new QueryClient();
  const view = (visible: boolean, revision: number, name = item.name) => <QueryClientProvider client={client}>
    <ProjectThumbnailProvider generation={8} revision={revision}>
      {visible && <ProjectThumbnail item={{ ...item, name, usageCount: 3 }} />}
    </ProjectThumbnailProvider>
  </QueryClientProvider>;
  const { rerender } = render(view(true, 0));
  await screen.findByRole("img");
  rerender(view(false, 0));
  rerender(view(true, 0));
  expect(await screen.findByRole("img")).toHaveProperty("src", "data:image/png;base64,first");
  expect(call).toHaveBeenCalledTimes(1);
  rerender(view(true, 0, "Umbenannt"));
  expect(screen.getByRole("img", { name: "Vorschau: Umbenannt" })).toBeTruthy();
  expect(call).toHaveBeenCalledTimes(1);
  vi.useFakeTimers();
  try {
    rerender(view(false, 1));
    frame = "edited";
    await act(async () => { await vi.advanceTimersByTimeAsync(2_000); });
  } finally {
    vi.useRealTimers();
  }
  expect(call).toHaveBeenCalledTimes(1);
  rerender(view(true, 1, "Umbenannt"));
  await waitFor(() => expect(screen.getByRole("img")).toHaveProperty("src", "data:image/png;base64,edited"));
  expect(call).toHaveBeenCalledTimes(2);
});

it("discards a first render still in flight when an edit requests newer pixels", async () => {
  let finish = (_frame: { src: string; time: number }) => {};
  const call = vi.mocked(engineCall).mockReset()
    .mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }))
    .mockResolvedValueOnce({ src: "data:image/png;base64,edited", time: 0 });
  const client = new QueryClient();
  const view = (revision: number) => <QueryClientProvider client={client}><ProjectThumbnailProvider generation={1} revision={revision}>
    <ProjectThumbnail item={item} />
  </ProjectThumbnailProvider></QueryClientProvider>;
  const { rerender } = render(view(0));
  await waitFor(() => expect(call).toHaveBeenCalledTimes(1));
  rerender(view(1));
  expect(await screen.findByRole("img")).toHaveProperty("src", "data:image/png;base64,edited");
  await act(async () => finish({ src: "data:image/png;base64,obsolete", time: 0 }));
  expect(screen.getByRole("img")).toHaveProperty("src", "data:image/png;base64,edited");
});
