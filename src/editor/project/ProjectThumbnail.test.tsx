import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { engineCall } from "../lib/engine";
import { ProjectThumbnail } from "./ProjectThumbnail";

vi.mock("../lib/engine", async (original) => ({ ...await original<typeof import("../lib/engine")>(), engineCall: vi.fn() }));

it("shows the rendered media preview", async () => {
  vi.mocked(engineCall).mockResolvedValue({ src: "data:image/png;base64,abc", time: 0 });
  render(<QueryClientProvider client={new QueryClient()}><ProjectThumbnail item={{ id: 12, name: "Clip.mov", type: "Footage" }} /></QueryClientProvider>);
  expect(await screen.findByRole("img", { name: "Vorschau: Clip.mov" })).toBeTruthy();
  expect(engineCall).toHaveBeenCalledWith("l8.thumbnail", { item: 12 });
});

it("shows a useful fallback when media cannot be decoded", async () => {
  vi.mocked(engineCall).mockRejectedValue(new Error("Offline"));
  render(<QueryClientProvider client={new QueryClient()}><ProjectThumbnail item={{ id: 14, name: "Missing.mov", type: "Footage" }} /></QueryClientProvider>);
  expect(await screen.findByText("Keine Vorschau")).toBeTruthy();
});


it("replaces a broken preview image with a fallback and recovers for another source", async () => {
  vi.mocked(engineCall).mockResolvedValueOnce({ src: "data:image/png;base64,broken", time: 0 }).mockResolvedValueOnce({ src: "data:image/png;base64,recovered", time: 0 });
  const client = new QueryClient();
  const { rerender } = render(<QueryClientProvider client={client}><ProjectThumbnail item={{ id: 21, name: "Broken.png", type: "Footage" }} /></QueryClientProvider>);
  fireEvent.error(await screen.findByRole("img", { name: "Vorschau: Broken.png" }));
  expect(screen.queryByRole("img")).toBeNull();
  expect(screen.getByText("Keine Vorschau")).toBeTruthy();
  rerender(<QueryClientProvider client={client}><ProjectThumbnail item={{ id: 22, name: "Recovered.png", type: "Footage" }} /></QueryClientProvider>);
  expect(await screen.findByRole("img", { name: "Vorschau: Recovered.png" })).toHaveProperty("src", "data:image/png;base64,recovered");
  expect(screen.queryByText("Keine Vorschau")).toBeNull();
});
