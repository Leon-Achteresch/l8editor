import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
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
