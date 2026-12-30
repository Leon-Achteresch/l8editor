import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { RecordingPopover } from "./RecordingPopover";
import { useRecordingStore } from "@/stores/recording-store";
import { createPreviewClock } from "../playback/lib/preview-clock";
import { encodeWav, mixToMono } from "./lib/encode-wav";

const mocks = vi.hoisted(() => ({ openMicrophone: vi.fn(), closeMicrophone: vi.fn(), saveRecording: vi.fn() }));
vi.mock("./lib/recording-source", () => mocks);
vi.mock("./RecorderMeter", () => ({ RecorderMeter: () => <p>Pegel</p> }));

class FakeRecorder {
  static last: FakeRecorder | undefined;
  static started = 0;
  state: "inactive" | "recording" | "paused" = "inactive";
  ondataavailable: ((event: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  size = 4;
  constructor() { FakeRecorder.last = this; }
  start() { FakeRecorder.started += 1; this.state = "recording"; }
  pause() { this.state = "paused"; }
  resume() { this.state = "recording"; }
  stop() { this.state = "inactive"; this.ondataavailable?.({ data: new Blob(["x".repeat(this.size)]) }); this.onstop?.(); }
}

const execute = vi.fn();
const onPlayback = vi.fn();
const onOpenChange = vi.fn();
beforeEach(() => {
  FakeRecorder.last = undefined;
  FakeRecorder.started = 0;
  vi.stubGlobal("MediaRecorder", FakeRecorder);
  execute.mockReset().mockResolvedValue(true);
  onPlayback.mockReset();
  onOpenChange.mockReset();
  mocks.openMicrophone.mockReset().mockResolvedValue({});
  mocks.closeMicrophone.mockReset();
  mocks.saveRecording.mockReset().mockResolvedValue("/film/Aufnahmen/Aufnahme 1.wav");
});

function setup() {
  const clock = createPreviewClock();
  const popover = (props = {}) => <RecordingPopover open onOpenChange={onOpenChange} comp={1} time={2.5} busy={false} playing={false} preparing={false} clock={clock} execute={execute} onPlayback={onPlayback} {...props} />;
  const view = render(popover());
  const show = (props = {}) => view.rerender(popover(props));
  onPlayback.mockImplementation((command) => show(command === "spacebar" ? { playing: true, preparing: true } : {}));
  return { user: userEvent.setup(), clock, show, unmount: view.unmount };
}

async function recordAlong({ user, show, clock }: ReturnType<typeof setup>) {
  await user.click(button("Aufnehmen"));
  await screen.findByText("Video wird vorbereitet …");
  show({ playing: true });
  act(() => { clock.update(null); clock.update(1); });
  await waitFor(() => expect(button("Fertig")).toHaveProperty("disabled", false));
}

const button = (name: string) => screen.getByRole("button", { name });

it("starts with the picture and places the sound where the picture started", async () => {
  const view = setup();
  await view.user.click(button("Aufnehmen"));
  expect(await screen.findByText("Pegel")).toBeTruthy();
  expect(await screen.findByText("Video wird vorbereitet …")).toBeTruthy();
  expect(onPlayback).toHaveBeenCalledExactlyOnceWith("spacebar");
  expect(FakeRecorder.last).toBeUndefined();
  view.show({ playing: true });
  expect(FakeRecorder.last).toBeUndefined();
  act(() => { view.clock.update(2.6); view.clock.update(2.63); view.clock.update(2.66); });
  expect(FakeRecorder.started).toBe(1);
  await waitFor(() => expect(button("Fertig")).toHaveProperty("disabled", false));
  view.show({ playing: true, preparing: true });
  expect(FakeRecorder.last?.state).toBe("paused");
  view.show({ playing: true });
  expect(FakeRecorder.last?.state).toBe("recording");
  await view.user.click(button("Fertig"));
  expect(onPlayback).toHaveBeenLastCalledWith("stop");
  await waitFor(() => expect(execute).toHaveBeenCalledExactlyOnceWith("file.import", { comp: 1, paths: ["/film/Aufnahmen/Aufnahme 1.wav"], addToComp: true, time: 2.6 }));
  expect(mocks.closeMicrophone).toHaveBeenCalled();
  expect(await screen.findByRole("button", { name: "Aufnehmen" })).toBeTruthy();
});

it("keeps the recording in its composition when the picture ends or starts over", async () => {
  const view = setup();
  await recordAlong(view);
  view.show({ comp: 2 });
  await waitFor(() => expect(execute).toHaveBeenCalledExactlyOnceWith("file.import", expect.objectContaining({ comp: 1 })));
  execute.mockClear();
  view.show();
  await screen.findByRole("button", { name: "Aufnehmen" });
  await recordAlong(view);
  act(() => { view.clock.update(8); view.clock.update(0); });
  await waitFor(() => expect(execute).toHaveBeenCalledOnce());
});

it("explains when the picture cannot play along", async () => {
  const { user } = setup();
  onPlayback.mockImplementation(() => {});
  await user.click(button("Aufnehmen"));
  expect((await screen.findByRole("alert")).textContent).toContain("Das Video lässt sich gerade nicht abspielen");
  expect(mocks.closeMicrophone).toHaveBeenCalled();
});

it("throws a discarded recording away and can stay silent", async () => {
  const { user } = setup();
  await user.click(screen.getByRole("checkbox", { name: "Video dabei abspielen" }));
  await user.click(button("Aufnehmen"));
  await user.click(await screen.findByRole("button", { name: "Verwerfen" }));
  expect(onPlayback).not.toHaveBeenCalledWith("spacebar");
  expect(mocks.saveRecording).not.toHaveBeenCalled();
  expect(await screen.findByRole("button", { name: "Aufnehmen" })).toBeTruthy();
});

it.each([
  ["NotAllowedError", "Kein Zugriff auf das Mikrofon"], ["NotFoundError", "Kein Mikrofon gefunden"], ["NotReadableError", "von einem anderen Programm"],
])("explains %s and stays usable", async (name, message) => {
  mocks.openMicrophone.mockRejectedValue(new DOMException("", name));
  const { user } = setup();
  await user.click(button("Aufnehmen"));
  expect((await screen.findByRole("alert")).textContent).toContain(message);
  expect(button("Aufnehmen")).toHaveProperty("disabled", false);
});

it("reports an empty recording and one that could not be inserted", async () => {
  const view = setup();
  const { user } = view;
  await recordAlong(view);
  if (FakeRecorder.last) FakeRecorder.last.size = 0;
  await user.click(button("Fertig"));
  expect((await screen.findByRole("alert")).textContent).toBe("Die Aufnahme war leer oder unlesbar.");
  execute.mockResolvedValue(false);
  await recordAlong(view);
  await user.click(button("Fertig"));
  expect((await screen.findByText(/liegt in \/film/)).textContent).toContain("nicht eingefügt");
});

it("reports a recording until its sound is in the timeline", async () => {
  const view = setup();
  let insert = (_inserted: boolean) => {};
  execute.mockImplementation(() => new Promise((done) => { insert = done; }));
  expect(useRecordingStore.getState().recording).toBe(false);
  await recordAlong(view);
  expect(useRecordingStore.getState().recording).toBe(true);
  await view.user.click(button("Fertig"));
  await waitFor(() => expect(execute).toHaveBeenCalled());
  expect(useRecordingStore.getState().recording).toBe(true);
  await act(async () => { insert(true); });
  await waitFor(() => expect(useRecordingStore.getState().recording).toBe(false));
});

it("releases the microphone when the editor goes away while recording", async () => {
  const view = setup();
  await recordAlong(view);
  await act(async () => view.unmount());
  expect(mocks.closeMicrophone).toHaveBeenCalled();
  expect(mocks.saveRecording).not.toHaveBeenCalled();
});

it("needs an open composition", () => {
  setup().show({ comp: null });
  expect(button("Aufnehmen")).toHaveProperty("disabled", true);
});

it("writes a valid mono wave file", () => {
  const mono = mixToMono([new Float32Array([1, 0.5]), new Float32Array([0, -0.5])]);
  expect([...mono]).toEqual([0.5, 0]);
  const bytes = encodeWav(new Float32Array([1, -2, 0]), 48000);
  const view = new DataView(bytes.buffer);
  expect(new TextDecoder().decode(bytes.slice(0, 4))).toBe("RIFF");
  expect([bytes.length, view.getUint32(24, true), view.getUint32(40, true), view.getInt16(44, true), view.getInt16(46, true)]).toEqual([50, 48000, 6, 32767, -32767]);
});
