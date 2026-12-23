import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { invoke } from "@tauri-apps/api/core";
import { SubtitleImportPanel } from "./SubtitleImportPanel";
import { engineCall } from "../../lib/engine";
import fixture from "./test/srt-preview.json";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));
vi.mock("../../lib/engine", () => ({ engineCall: vi.fn() }));

const SRT = "1\n00:00:00,010 --> 00:00:01,010\nHallo\n";
const profile = (id: string, ready: boolean) => ({ id, label: id, needsKey: false, ready, baseUrl: null, defaultModel: null });

function mockAi(profiles: unknown[], transcription: () => Promise<unknown>) {
  vi.mocked(invoke).mockImplementation(async (command) => command === "ai_profiles" ? profiles : transcription());
}

function open() {
  render(<SubtitleImportPanel comp={{ id: 4, name: "Talk", frameRate: 25, duration: 3 }} generation={1} revision={2} busy={false} execute={vi.fn().mockResolvedValue(true)} />);
  fireEvent.click(screen.getByRole("button", { name: "Untertitel importieren" }));
}

beforeEach(() => {
  vi.mocked(invoke).mockReset();
  vi.mocked(engineCall).mockReset().mockResolvedValue(fixture);
});

it("transcribes the composition with the chosen endpoint into the SRT text for the usual preview", async () => {
  mockAi([profile("anthropic", true), profile("custom", true)], async () => SRT);
  open();
  const model = await screen.findByRole("textbox", { name: "Transkriptionsmodell" });
  fireEvent.change(model, { target: { value: "whisper-large-v3" } });
  fireEvent.click(screen.getByRole("button", { name: "Transkribieren" }));
  await waitFor(() => expect(screen.getByRole("textbox", { name: "SRT-Text" })).toHaveProperty("value", SRT));
  expect(invoke).toHaveBeenCalledWith("ai_transcribe", expect.objectContaining({ profile: "custom", model: "whisper-large-v3", comp: 4 }));
  expect(engineCall).not.toHaveBeenCalled();
});

it("says where the sound goes before anything is sent", async () => {
  mockAi([{ ...profile("custom", true), baseUrl: "https://speech.example.com/v1" }], async () => SRT);
  open();
  expect(await screen.findByText("Der Ton der Komposition geht an speech.example.com.")).toBeTruthy();
  expect(invoke).not.toHaveBeenCalledWith("ai_transcribe", expect.anything());
});

it("explains what is missing without a usable profile", async () => {
  mockAi([profile("anthropic", true), profile("ollama", true), profile("custom", false)], async () => SRT);
  open();
  expect(await screen.findByText(/Endpunkt mit Transkription einrichten/)).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Transkribieren" })).toBeNull();
});

it("shows the provider error and keeps the text empty", async () => {
  mockAi([profile("custom", true)], async () => { throw "Eigener Endpunkt: no such route"; });
  open();
  fireEvent.click(await screen.findByRole("button", { name: "Transkribieren" }));
  expect((await screen.findByRole("alert")).textContent).toBe("Eigener Endpunkt: no such route");
  expect(screen.getByRole("textbox", { name: "SRT-Text" })).toHaveProperty("value", "");
});

it("shows why the profiles could not be loaded", async () => {
  vi.mocked(invoke).mockRejectedValue("Schlüsselbund gesperrt.");
  open();
  expect((await screen.findByRole("alert")).textContent).toBe("Schlüsselbund gesperrt.");
});

it("cancels a running transcription when the import closes", async () => {
  mockAi([profile("custom", true)], () => new Promise(() => undefined));
  const view = render(<SubtitleImportPanel comp={{ id: 4, name: "Talk", frameRate: 25, duration: 3 }} generation={1} revision={2} busy={false} execute={vi.fn().mockResolvedValue(true)} />);
  fireEvent.click(screen.getByRole("button", { name: "Untertitel importieren" }));
  fireEvent.click(await screen.findByRole("button", { name: "Transkribieren" }));
  const started = vi.mocked(invoke).mock.calls.find(([command]) => command === "ai_transcribe");
  view.unmount();
  expect(invoke).toHaveBeenCalledWith("ai_cancel", { id: (started?.[1] as { id: string }).id });
});
