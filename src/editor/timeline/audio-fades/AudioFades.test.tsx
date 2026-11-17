import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { clearMocks, mockIPC } from "@tauri-apps/api/mocks";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { TrackTimeline } from "../TrackTimeline";
import { MotionProvider } from "@/providers/motion-provider";
import type { TimelineClip } from "../types/timeline-track";
import type { AudioFadeState } from "./types/audio-fades";

const clip: TimelineClip = { id: 7, name: "Soundbett", type: "Footage", audioOnly: true, hasAudio: true, in: 1, out: 4, start: 1, stretch: 100 };
const target = { comp: 1, layer: clip.id };
const empty: AudioFadeState = {
  target, revision: 2, projectEpoch: 1, locked: false, duration: 3,
  fades: { fadeInMs: 0, fadeOutMs: 0 }, effectiveIn: 0, effectiveOut: 0,
};
const execute = vi.fn();
const ipc = vi.fn();
const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

function view(selectedLayers = [clip.id], selectedClip = clip) {
  return <MotionProvider><QueryClientProvider client={client}><main className="editor">
    <TrackTimeline comp={{ id: 1, name: "Titel", width: 320, height: 180, duration: 8, frameRate: 25, layers: [selectedClip] }}
      time={0} selectedLayers={selectedLayers} busy={false} execute={execute} />
  </main></QueryClientProvider></MotionProvider>;
}
beforeEach(() => {
  execute.mockReset().mockResolvedValue(true);
  ipc.mockReset().mockReturnValue(empty);
  Object.defineProperty(globalThis, "isTauri", { value: true, configurable: true });
  mockIPC((command, args) => {
    if (command !== "l8engine_call") throw new Error("Unerwartete IPC");
    return ipc(args);
  });
});
afterEach(() => { clearMocks(); client.clear(); });

const launcher = () => screen.getByRole("button", { name: "Audiofades bearbeiten" });
const apply = () => screen.getByRole("button", { name: "Fades übernehmen" });

async function open() {
  const user = userEvent.setup();
  launcher().focus();
  await user.keyboard("{Enter}");
  const start = await screen.findByRole("spinbutton", { name: "Fade-in (s)" });
  return { user, start, end: screen.getByRole("spinbutton", { name: "Fade-out (s)" }) };
}

it("uses the selected Audio Track clip, previews effective durations and writes both on confirmation", async () => {
  render(view());
  expect(ipc).not.toHaveBeenCalled();
  const { user, start, end } = await open();
  expect(ipc).toHaveBeenCalledExactlyOnceWith({ command: "audio.fadeState", params: { target } });
  expect(apply()).toHaveProperty("disabled", true);
  fireEvent.change(start, { target: { value: "2.5" } });
  fireEvent.change(end, { target: { value: "2.5" } });
  expect(screen.getByText("An Clipdauer angepasst · 1,5 s rein / 1,5 s raus")).toBeTruthy();
  expect(execute).not.toHaveBeenCalled();
  await user.dblClick(apply());
  expect(execute).toHaveBeenCalledExactlyOnceWith("audio.setFades", {
    target, fades: { fadeInMs: 2500, fadeOutMs: 2500 }, revision: 2, projectEpoch: 1,
  });
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(document.activeElement).toBe(launcher());
});

it("shows saved settings and native effective lengths after trim, including zero to remove a fade", async () => {
  ipc.mockReturnValue({ ...empty, duration: 0.04, revision: 3, fades: { fadeInMs: 1000, fadeOutMs: 1000 }, effectiveIn: 0.02, effectiveOut: 0.02 });
  render(view([clip.id], { ...clip, in: 2, out: 2.04, audioFades: { fadeInMs: 1000, fadeOutMs: 1000 } }));
  const { start, end, user } = await open();
  expect(start).toHaveProperty("value", "1");
  expect(end).toHaveProperty("value", "1");
  expect(screen.getByText("An Clipdauer angepasst · 0,02 s rein / 0,02 s raus")).toBeTruthy();
  fireEvent.change(start, { target: { value: "60.001" } });
  expect(apply()).toHaveProperty("disabled", true);
  fireEvent.change(start, { target: { value: "0" } });
  expect(screen.getByText("An Clipdauer angepasst · 0 s rein / 0,04 s raus")).toBeTruthy();
  await user.click(apply());
  expect(execute).toHaveBeenCalledExactlyOnceWith("audio.setFades", {
    target, fades: { fadeInMs: 0, fadeOutMs: 1000 }, revision: 3, projectEpoch: 1,
  });
});

it("reports a rejected update and reads fresh state before saving again", async () => {
  execute.mockResolvedValueOnce(false);
  render(view());
  const { user, start } = await open();
  fireEvent.change(start, { target: { value: "0.5" } });
  await user.click(apply());
  expect((await screen.findByRole("alert")).textContent).toContain("aktuellen Clipzustand");
  ipc.mockReturnValue({ ...empty, revision: 7 });
  await user.click(screen.getByRole("button", { name: "Neu laden" }));
  fireEvent.change(await screen.findByRole("spinbutton", { name: "Fade-in (s)" }), { target: { value: "0.75" } });
  await user.click(apply());
  expect(execute).toHaveBeenLastCalledWith("audio.setFades", expect.objectContaining({
    revision: 7, fades: { fadeInMs: 750, fadeOutMs: 0 },
  }));
});

it("hides the action for multiple selections and disables it while clip timing has a draft", () => {
  const { rerender } = render(view([clip.id, 8]));
  expect(screen.queryByRole("button", { name: "Audiofades bearbeiten" })).toBeNull();
  rerender(view());
  fireEvent.change(screen.getByRole("spinbutton", { name: "Clip-Ende" }), { target: { value: "3" } });
  expect(launcher()).toHaveProperty("disabled", true);
  expect(ipc).not.toHaveBeenCalled();
});
