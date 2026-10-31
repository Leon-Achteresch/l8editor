import { createRef } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, expect, it, vi } from "vitest";
import { PreviewPanel } from "./PreviewPanel";
import { engineCall } from "./lib/engine";

vi.mock("./lib/engine", () => ({ engineCall: vi.fn() }));
beforeEach(() => vi.mocked(engineCall).mockReset());

const comp = { id: 1, name: "Intro", width: 640, height: 360, duration: 5, frameRate: 30, layers: [] };
const settings = { loop: true, resolution: "auto", range: "workArea", playFrom: "currentTime", plan: { start: 0, first: 0, end: 149, fps: 30, step: 1 } };

function setup() {
  vi.mocked(engineCall).mockResolvedValue(settings);
  const execute = vi.fn().mockResolvedValue(true);
  const onPlayback = vi.fn();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><PreviewPanel comp={comp} time={0} busy={false} playing={false} execute={execute} onPlayback={onPlayback}
    surface={{ canvasRef: createRef<HTMLCanvasElement>(), active: false, preparing: false, progress: 0 }} /></QueryClientProvider>);
  return { user: userEvent.setup(), execute, onPlayback };
}

it("runs transport navigation and delegates playback to the React player", async () => {
  const { user, execute, onPlayback } = setup();
  await user.click(screen.getByRole("button", { name: "Erster Frame" }));
  expect(execute).toHaveBeenLastCalledWith("time.start");
  await user.click(screen.getByRole("button", { name: "Letzter Frame" }));
  expect(execute).toHaveBeenLastCalledWith("time.end");
  await user.click(screen.getByRole("button", { name: "Vorschau wiedergeben" }));
  expect(onPlayback).toHaveBeenCalledOnce();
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
