import { createRef } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, expect, it, vi } from "vitest";
import { PreviewPanel } from "./PreviewPanel";
import { engineCall } from "../lib/engine";

vi.mock("../lib/engine", () => ({ engineCall: vi.fn() }));
beforeEach(() => vi.mocked(engineCall).mockReset());

const comp = { id: 1, name: "Intro", width: 640, height: 360, duration: 5, frameRate: 30, layers: [] };
const settings = { loop: true, resolution: "auto", range: "workArea", playFrom: "currentTime", plan: { start: 0, first: 0, end: 149, fps: 30, step: 1 } };

function setup(execute = vi.fn().mockResolvedValue(true)) {
  vi.mocked(engineCall).mockResolvedValue(settings);
  const onPlayback = vi.fn();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><PreviewPanel comp={comp} time={0} busy={false} playing={false} execute={execute} onPlayback={onPlayback}
    surface={{ canvasRef: createRef<HTMLCanvasElement>(), active: false, preparing: false, progress: 0 }} /></QueryClientProvider>);
  return { user: userEvent.setup(), execute, onPlayback };
}

it("contains settings without duplicating the viewer transport", () => {
  setup();
  expect(screen.queryByRole("button", { name: "Erster Frame" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Vorschau wiedergeben" })).toBeNull();
});

it("persists loop, range and resolution for the spacebar preview", async () => {
  const { user, execute } = setup();
  await waitFor(() => expect(screen.getByRole("checkbox", { name: "Vorschau wiederholen" })).toHaveProperty("checked", true));
  await user.click(screen.getByRole("checkbox", { name: "Vorschau wiederholen" }));
  expect(execute).toHaveBeenCalledWith("playback.settings.set", { shortcut: "spacebar", loop: false });
  await user.click(screen.getByRole("combobox", { name: "Vorschaubereich" }));
  await user.click(screen.getByRole("option", { name: "Gesamte Dauer" }));
  expect(execute).toHaveBeenCalledWith("playback.settings.set", { shortcut: "spacebar", range: "entireDuration" });
  await user.click(screen.getByRole("combobox", { name: "Vorschauauflösung" }));
  await user.click(screen.getByRole("option", { name: "Halb" }));
  expect(execute).toHaveBeenCalledWith("playback.settings.set", { shortcut: "spacebar", resolution: "half" });
});


it.each(["failed", "rejected"])("reports %s setting changes", async (failure) => {
  const execute = failure === "failed" ? vi.fn().mockResolvedValue(false) : vi.fn().mockRejectedValue(new Error("Verbindung unterbrochen"));
  const { user } = setup(execute);
  await waitFor(() => expect(screen.getByRole("checkbox", { name: "Vorschau wiederholen" })).toHaveProperty("checked", true));
  await user.click(screen.getByRole("checkbox", { name: "Vorschau wiederholen" }));
  expect(await screen.findByRole("alert")).toHaveProperty("textContent", failure === "failed" ? "Vorschauoptionen konnten nicht gespeichert werden." : "Verbindung unterbrochen");
});


it("supports the largest saved custom factor and allows choosing full size", async () => {
  const execute = vi.fn().mockResolvedValue(true);
  vi.mocked(engineCall).mockResolvedValue({ ...settings, resolution: "custom", customResolution: 40 });
  const user = userEvent.setup();
  render(<QueryClientProvider client={new QueryClient()}><PreviewPanel comp={comp} time={0} busy={false} playing={false} execute={execute} onPlayback={vi.fn()} surface={{ canvasRef: createRef<HTMLCanvasElement>(), active: false, preparing: false, progress: 0 }} /></QueryClientProvider>);
  const scale = await screen.findByRole("combobox", { name: "Benutzerdefinierte Vorschauskalierung" });
  expect(scale.textContent).toContain("1:40");
  await user.click(scale);
  await user.click(screen.getByRole("option", { name: "1:1" }));
  expect(execute).toHaveBeenCalledWith("playback.settings.set", { shortcut: "spacebar", customResolution: 1 });
});


it("keeps settings disabled without an active composition and avoids engine requests", () => {
  const execute = vi.fn();
  render(<QueryClientProvider client={new QueryClient()}><PreviewPanel comp={null} time={0} busy={false} playing={false} execute={execute} onPlayback={vi.fn()} surface={{ canvasRef: createRef<HTMLCanvasElement>(), active: false, preparing: false, progress: 0 }} /></QueryClientProvider>);
  for (const field of screen.getAllByRole("combobox")) expect(field).toHaveProperty("disabled", true);
  expect(screen.getByRole("checkbox", { name: "Vorschau wiederholen" })).toHaveProperty("disabled", true);
  expect(engineCall).not.toHaveBeenCalled();
  expect(execute).not.toHaveBeenCalled();
});
