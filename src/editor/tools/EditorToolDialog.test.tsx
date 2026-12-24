import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, expect, it, vi } from "vitest";
import { EditorToolDialog } from "./EditorToolDialog";
import type { Snapshot } from "../types/editor";

const mocks = vi.hoisted(() => ({ engineCall: vi.fn() }));
vi.mock("../lib/engine", () => ({ engineCall: mocks.engineCall }));

type Comp = NonNullable<Snapshot["comp"]>;
type Clip = Comp["layers"][number];

const execute = vi.fn();
const onClose = vi.fn();
const clip = (id: number, name: string, options: Partial<Clip> = {}): Clip => ({ id, name, type: "Footage", hasAudio: true, audioOnly: true, in: 0, out: 10, start: 0, stretch: 100, ...options });
const voice = clip(1, "Stimme");
const music = clip(2, "Musik");
const title = clip(3, "Titel", { type: "Text", hasAudio: false, audioOnly: false });

beforeEach(() => {
  execute.mockReset().mockResolvedValue(true);
  onClose.mockReset();
  mocks.engineCall.mockReset();
});

function setup(command: string, layers: Clip[], selectedLayers: number[]) {
  const comp = { id: 7, name: "Video", width: 1920, height: 1080, duration: 20, frameRate: 30, layers } satisfies Comp;
  const project = { path: null, dirty: false, time: 0, selectedLayers, items: [] } satisfies Snapshot["project"];
  render(<QueryClientProvider client={new QueryClient()}>
    <EditorToolDialog tool={{ command, run: 1 }} comp={comp} project={project} busy={false} execute={execute} onClose={onClose} />
  </QueryClientProvider>);
  return userEvent.setup();
}

const button = (name: string) => screen.getByRole("button", { name });

it("measures first and shows what matching the loudness will do", async () => {
  mocks.engineCall.mockResolvedValue({ integrated: -21.3, peak: -12, seconds: 10 });
  const user = setup("audio.normalize", [voice, music], [1]);
  expect(await screen.findByText("Jetzt -21,3 LUFS · danach -14,0 LUFS (+7,3 dB)")).toBeTruthy();
  expect(mocks.engineCall).toHaveBeenCalledExactlyOnceWith("audio.loudness", { comp: 7, layers: [1] });
  await user.click(button("Angleichen"));
  expect(execute).toHaveBeenCalledExactlyOnceWith("audio.normalize", { comp: 7, layers: [1], target: -14, peak: -1 });
  await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
});

it("explains when loud peaks limit the gain and when there is nothing to hear", async () => {
  mocks.engineCall.mockResolvedValueOnce({ integrated: -20, peak: -3, seconds: 10 });
  setup("audio.normalize", [voice], []);
  expect(await screen.findByText(/danach -18,0 LUFS \(\+2,0 dB\)\. Mehr geht nicht/)).toBeTruthy();
  expect(mocks.engineCall).toHaveBeenCalledExactlyOnceWith("audio.loudness", { comp: 7 });
});

it("does not offer sound tools without a sounding clip", () => {
  setup("audio.normalize", [title], [3]);
  expect(screen.getByRole("alert").textContent).toBe("In dieser Komposition ist kein Ton.");
  expect(button("Angleichen")).toHaveProperty("disabled", true);
  expect(mocks.engineCall).not.toHaveBeenCalled();
});

it("lowers the selected music and keeps the dialog open after a failure", async () => {
  execute.mockResolvedValueOnce(false);
  const user = setup("audio.duck", [voice, music], [2]);
  await user.click(button("Absenken"));
  expect(execute).toHaveBeenCalledExactlyOnceWith("audio.duck", { comp: 7, music: [2], amount: -12, attack: 0.25, release: 0.6 });
  expect((await screen.findByRole("alert")).textContent).toBe("Die Musik konnte nicht abgesenkt werden.");
  expect(onClose).not.toHaveBeenCalled();
});

it.each([["audio.duck", "Musik"], ["clip.removeSilences", "Clip"]])("starts %s with the topmost clip that has sound", (command, label) => {
  mocks.engineCall.mockResolvedValue({ layer: 2, pauses: [], seconds: 0 });
  setup(command, [clip(4, "Fortschrittsbalken", { type: "Composition", hasAudio: false, audioOnly: false }), music, voice], []);
  expect(screen.getByRole("combobox", { name: label }).textContent).toBe("Musik");
});

it.each(["audio.duck", "clip.removeSilences"])("says so when %s finds no clip with sound", (command) => {
  setup(command, [clip(4, "Fortschrittsbalken", { type: "Composition", hasAudio: false, audioOnly: false })], [4]);
  expect(screen.getByRole("alert").textContent).toBe("In dieser Komposition ist kein Clip mit Ton.");
});

it("needs a second sounding clip to lower music", () => {
  setup("audio.duck", [music, title], [2]);
  expect(screen.getByRole("alert").textContent).toBe("Es fehlt ein zweiter Clip mit Sprache.");
  expect(button("Absenken")).toHaveProperty("disabled", true);
});

it("counts the pauses before cutting and checks the numbers", async () => {
  mocks.engineCall.mockResolvedValue({ layer: 1, pauses: [{ start: 1, end: 2 }, { start: 4, end: 5.5 }], seconds: 2.5 });
  const user = setup("clip.removeSilences", [voice], [1]);
  expect(await screen.findByText("2 Pausen, zusammen 2,5 s")).toBeTruthy();
  fireEvent.change(screen.getByRole("spinbutton", { name: "Kürzeste Pause (s)" }), { target: { value: "0" } });
  expect(screen.getByRole("alert").textContent).toContain("0,1 bis 30 s");
  expect(button("Pausen entfernen")).toHaveProperty("disabled", true);
  fireEvent.change(screen.getByRole("spinbutton", { name: "Kürzeste Pause (s)" }), { target: { value: "1" } });
  await screen.findByText("2 Pausen, zusammen 2,5 s");
  await user.click(button("Pausen entfernen"));
  expect(execute).toHaveBeenCalledExactlyOnceWith("clip.removeSilences", { comp: 7, layer: 1, min: 1, padding: 0.1 });
});

it("translates the engine's answer when there is no beat", async () => {
  mocks.engineCall.mockRejectedValue(new Error("audio.beats: no steady beat found"));
  setup("audio.markBeats", [music], [2]);
  expect((await screen.findByRole("alert")).textContent).toBe("Kein gleichmäßiger Takt gefunden.");
  expect(button("Marker setzen")).toHaveProperty("disabled", true);
});

it("marks every second beat", async () => {
  mocks.engineCall.mockResolvedValue({ bpm: 120.2, beats: Array.from({ length: 21 }, (_, index) => index / 2) });
  const user = setup("audio.markBeats", [music], [2]);
  expect(await screen.findByText("120 Schläge pro Minute · 21 Marker")).toBeTruthy();
  await user.click(button("Marker setzen"));
  expect(execute).toHaveBeenCalledExactlyOnceWith("audio.markBeats", { comp: 7, layer: 2, every: 1 });
});

it("shows the new length of a speed curve and skips clips without tempo", async () => {
  const user = setup("clip.speedRamp", [voice, title], [1, 3]);
  await user.click(button("Immer schneller"));
  expect(screen.getByRole("status").textContent).toContain("10,0 s werden zu 5,7 s");
  await user.click(button("Anwenden"));
  expect(execute).toHaveBeenCalledExactlyOnceWith("clip.speedRamp", { comp: 7, layers: [1], preset: "accelerate" });
});

it("asks for a clip with tempo first", () => {
  setup("clip.speedRamp", [title], [3]);
  expect(screen.getByRole("status").textContent).toContain("Wähle zuerst ein Video");
  expect(button("Anwenden")).toHaveProperty("disabled", true);
});

it("pastes only the chosen attributes", async () => {
  const user = setup("clip.pasteAttributes", [voice, title], [1, 3]);
  await user.click(screen.getByRole("checkbox", { name: "Effekte" }));
  await user.click(button("In 2 Clips einfügen"));
  expect(execute).toHaveBeenCalledExactlyOnceWith("clip.pasteAttributes", { comp: 7, layers: [1, 3], attributes: ["transform", "opacity", "blend", "masks", "styles", "audio"] });
});
