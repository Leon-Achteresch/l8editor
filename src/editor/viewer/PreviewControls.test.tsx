import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { PreviewControls } from "./PreviewControls";
import { engineCall } from "../lib/engine";

vi.mock("../lib/engine", () => ({ engineCall: vi.fn() }));

it("keeps navigation on the preview and opens its settings on demand", async () => {
  const user = userEvent.setup();
  const execute = vi.fn().mockResolvedValue(true);
  const onPlayback = vi.fn();
  vi.mocked(engineCall).mockResolvedValue({ loop: true, resolution: "auto", range: "workArea", playFrom: "currentTime", plan: { start: 0, first: 0, end: 149, fps: 30, step: 1 } });
  render(<QueryClientProvider client={new QueryClient()}><PreviewControls
    comp={{ id: 7, name: "Intro", width: 1920, height: 1080, frameRate: 30, duration: 5, layers: [] }} time={0} busy={false} playing={false}
    clock={{ subscribe: () => () => {}, getTime: () => null, update: () => {} }} execute={execute} onPlayback={onPlayback} />
  </QueryClientProvider>);
  expect(screen.queryByRole("combobox", { name: "Vorschaubereich" })).toBeNull();
  for (const [name, command] of [["Erster Frame", "time.start"], ["Vorheriger Frame", "time.previousFrame"], ["Nächster Frame", "time.nextFrame"], ["Letzter Frame", "time.end"]]) {
    await user.click(screen.getByRole("button", { name }));
    expect(execute).toHaveBeenLastCalledWith(command);
  }
  await user.click(screen.getByRole("button", { name: "Vorschau wiedergeben" }));
  expect(onPlayback).toHaveBeenCalledOnce();
  await user.click(screen.getByRole("button", { name: "Vorschauoptionen" }));
  expect(screen.getAllByRole("button", { name: "Erster Frame" })).toHaveLength(1);
  expect(screen.getAllByRole("button", { name: "Vorschau wiedergeben" })).toHaveLength(1);
  const resolution = await screen.findByRole("combobox", { name: "Vorschauauflösung" });
  await user.click(resolution);
  await user.click(screen.getByRole("option", { name: "Halb" }));
  expect(execute).toHaveBeenCalledWith("playback.settings.set", { shortcut: "spacebar", resolution: "half" });
  await user.keyboard("{Escape}");
  await waitFor(() => expect(screen.queryByRole("dialog", { name: "Vorschauoptionen" })).toBeNull());
});

it("leaves the preparation progress to the stage overlay", () => {
  render(<QueryClientProvider client={new QueryClient()}><PreviewControls
    comp={{ id: 7, name: "Intro", width: 1920, height: 1080, frameRate: 30, duration: 5, layers: [] }} time={0} busy playing={false}
    clock={{ subscribe: () => () => {}, getTime: () => null, update: () => {} }} execute={vi.fn()} onPlayback={vi.fn()} />
  </QueryClientProvider>);
  expect(screen.getByRole("status", { name: "Aktuelle Zeit" })).toBeTruthy();
  expect(screen.queryByText(/40 %/)).toBeNull();
});
