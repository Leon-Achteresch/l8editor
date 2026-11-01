import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { expect, it, vi } from "vitest";
import { RenderQueuePanel } from "./RenderQueuePanel";
import { engineCall } from "../lib/engine";

vi.mock("../lib/engine", () => ({ engineCall: vi.fn() }));

it("queues a composition at the given destination and renders the queue", async () => {
  const user = userEvent.setup();
  const execute = vi.fn().mockResolvedValue(true);
  const empty = { items: [], rendering: false };
  const queued = { items: [{ id: 4, compName: "Intro", statusLabel: "Queued", outputPath: "/tmp/intro.mp4", renderSettingsSummary: "Best Settings", outputModuleSummary: "H.264" }], rendering: false };
  vi.mocked(engineCall).mockResolvedValueOnce(empty).mockResolvedValue(queued);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><RenderQueuePanel comp={{ id: 1, name: "Intro", width: 640, height: 360, frameRate: 30, duration: 5, layers: [] }} busy={false} execute={execute} /></QueryClientProvider>);
  await screen.findByText("Keine Komposition in der Renderliste.");
  await user.type(screen.getByRole("textbox", { name: "Render-Ausgabepfad" }), "/tmp/intro.mp4");
  await user.click(screen.getByRole("button", { name: "Zur Renderliste" }));
  expect(execute).toHaveBeenCalledWith("renderQueue.add", { comp: 1, output: "/tmp/intro.mp4" });
  await screen.findByRole("cell", { name: "Intro" });
  await user.click(screen.getByRole("button", { name: "Rendern" }));
  await waitFor(() => expect(execute).toHaveBeenCalledWith("renderQueue.render", { wait: false }));
});
