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
  fireEvent.change(model, { target: { value: "gpt-4o-transcribe" } });
  fireEvent.click(screen.getByRole("button", { name: "Transkribieren" }));
  await waitFor(() => expect(screen.getByRole("textbox", { name: "SRT-Text" })).toHaveProperty("value", SRT));
  expect(invoke).toHaveBeenCalledWith("ai_transcribe", expect.objectContaining({ profile: "custom", model: "gpt-4o-transcribe", comp: 4 }));
  expect(engineCall).not.toHaveBeenCalled();
});

it("explains what is missing without a usable profile", async () => {
  mockAi([profile("anthropic", true), profile("custom", false)], async () => SRT);
  open();
  expect(await screen.findByText(/eigenen OpenAI-kompatiblen Endpunkt einrichten/)).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Transkribieren" })).toBeNull();
});

it("shows the provider error and keeps the text empty", async () => {
  mockAi([profile("custom", true)], async () => { throw "Eigener Endpunkt: no such route"; });
  open();
  fireEvent.click(await screen.findByRole("button", { name: "Transkribieren" }));
  expect((await screen.findByRole("alert")).textContent).toBe("Eigener Endpunkt: no such route");
  expect(screen.getByRole("textbox", { name: "SRT-Text" })).toHaveProperty("value", "");
});
