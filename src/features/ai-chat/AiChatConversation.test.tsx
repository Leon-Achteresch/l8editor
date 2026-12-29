import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { useFeedbackStore } from "@/features/feedback/lib/feedback-store";
import { AiChatConversation } from "./AiChatConversation";
import { REFERENCE_REQUEST } from "./reference/lib/reference-message";
import type { AiChatConversationProps } from "./types/ai-chat-conversation";
import type { AnswerMode } from "./types/answer-mode";

const mocks = vi.hoisted(() => ({ invoke: vi.fn(), open: vi.fn() }));
vi.mock("@tauri-apps/api/core", () => ({ invoke: mocks.invoke, isTauri: () => true, Channel: class { onmessage: ((event: unknown) => void) | null = null; } }));
vi.mock("@tauri-apps/api/webview", () => ({ getCurrentWebview: () => ({ onDragDropEvent: async () => () => undefined }) }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: mocks.open }));

const SHEET = { mediaType: "image/jpeg", data: "QUJD", width: 780, height: 444, times: [0.5, 1], caption: "Bilder 1–2" };
const VIDEO = { name: "reel.mp4", width: 1920, height: 1080, duration: 8, start: 0, end: 8, still: false, profile: "Tempo: ruhig", sheet: SHEET, detailedSheet: SHEET };

let settle: { resolve: (video: unknown) => void; reject: (reason: unknown) => void };

function chatWith(send: AiChatConversationProps["chat"]["send"]): AiChatConversationProps["chat"] {
  return {
    messages: [], long: false, liveText: "", pendingResults: [], answers: [], pendingCardId: null, ready: true, staysLocal: false, studioRunning: false, busy: false, stopping: false, error: null,
    send, answerCard: vi.fn(), stop: vi.fn(), undo: vi.fn(), retry: vi.fn(), reset: vi.fn(),
  };
}

beforeEach(() => {
  useFeedbackStore.setState({ request: null });
  mocks.open.mockReset().mockResolvedValue("C:\\Clips\\reel.mp4");
  mocks.invoke.mockReset().mockImplementation((command: string) => command === "reference_analyze"
    ? new Promise((resolve, reject) => { settle = { resolve, reject }; })
    : Promise.resolve(undefined));
});

async function attach() {
  const user = userEvent.setup();
  const send = vi.fn();
  const view = render(<AiChatConversation chat={chatWith(send)} mode="do" onModeChange={vi.fn()} />);
  await user.click(screen.getByRole("button", { name: "Stilvorlage anhängen" }));
  await screen.findByRole("status");
  const switchTo = (mode: AnswerMode) => view.rerender(<AiChatConversation chat={chatWith(send)} mode={mode} onModeChange={vi.fn()} />);
  return { user, send, switchTo, input: screen.getByRole("textbox", { name: "Nachricht" }) };
}

it("waits for the reference and then sends its profile and images once", async () => {
  const { user, send, input } = await attach();
  await user.type(input, "{Enter}");
  expect(send).not.toHaveBeenCalled();

  await act(async () => settle.resolve(VIDEO));
  await screen.findByText("reel.mp4");
  await user.type(input, "{Enter}");
  expect(send).toHaveBeenCalledTimes(1);
  const [text, blocks] = send.mock.calls[0] ?? [];
  expect(text).toBe(REFERENCE_REQUEST);
  expect(blocks).toEqual(expect.arrayContaining([
    { type: "image", media_type: "image/jpeg", data: "QUJD" },
    { type: "text", text: expect.stringContaining("Tempo: ruhig") },
  ]));
  expect(JSON.stringify(blocks)).not.toContain("reel.mp4");
  expect(screen.queryByRole("region", { name: "Stilvorlage" })).toBeNull();
});

it("cancels a running analysis and removes the card", async () => {
  const { user } = await attach();
  await user.click(screen.getByRole("button", { name: "Auswertung abbrechen" }));
  const id = mocks.invoke.mock.calls.find(([command]) => command === "reference_analyze")?.[1].id;
  expect(mocks.invoke).toHaveBeenCalledWith("ai_cancel", { id });
  await waitFor(() => expect(screen.queryByRole("region", { name: "Stilvorlage" })).toBeNull());
});

it("names the problem of an unreadable file", async () => {
  await attach();
  await act(async () => settle.reject("Die Datei enthält kein lesbares Video."));
  expect(await screen.findByText(/kein lesbares Video/)).toBeTruthy();
});

it("keeps the attached reference when the next file cannot be read", async () => {
  const { user } = await attach();
  await act(async () => settle.resolve(VIDEO));
  mocks.open.mockResolvedValue("C:\\Clips\\defekt.mp4");
  await user.click(screen.getByRole("button", { name: "Stilvorlage anhängen" }));
  await screen.findByRole("status");
  expect(screen.queryByText("Ausschnitt")).toBeNull();
  await act(async () => settle.reject("Die Datei enthält kein lesbares Video."));
  expect(await screen.findByText(/kein lesbares Video/)).toBeTruthy();
  expect(screen.getByText("reel.mp4")).toBeTruthy();
});

it("holds the message back until a changed range has been read", async () => {
  const { user, send, input } = await attach();
  await act(async () => settle.resolve(VIDEO));
  const [first] = await screen.findAllByRole("slider");
  first?.focus();
  await user.keyboard("{ArrowRight}{ArrowRight}");
  expect(screen.getByText("0:00,2–0:08,0")).toBeTruthy();
  await user.type(input, "{Enter}");
  expect(send).not.toHaveBeenCalled();

  const reads = () => mocks.invoke.mock.calls.filter(([command]) => command === "reference_analyze");
  await waitFor(() => expect(reads()).toHaveLength(2), { timeout: 2000 });
  expect(reads()[1]?.[1]).toMatchObject({ start: 0.2, end: 8 });
  await act(async () => settle.resolve({ ...VIDEO, start: 0.2 }));
  await user.type(input, "{Enter}");
  expect(send).toHaveBeenCalledTimes(1);
});

it("leaves the reference out while the assistant shows how it is done", async () => {
  const { user, send, switchTo, input } = await attach();
  await act(async () => settle.resolve(VIDEO));
  switchTo("show");
  expect(screen.queryByRole("button", { name: "Stilvorlage anhängen" })).toBeNull();
  await user.type(input, "{Enter}");
  expect(send).not.toHaveBeenCalled();
  await user.type(input, "Wie exportiere ich?{Enter}");
  expect(send).toHaveBeenCalledWith("Wie exportiere ich?");
  switchTo("do");
  expect(screen.getByText("reel.mp4")).toBeTruthy();
});

it("sends a problem report without the attached reference and keeps it for later", async () => {
  const { user, send, input } = await attach();
  await act(async () => settle.resolve(VIDEO));
  act(() => useFeedbackStore.setState({ request: { error: null } }));
  expect(screen.queryByRole("button", { name: "Stilvorlage anhängen" })).toBeNull();
  await user.type(input, "Der Export hängt.{Enter}");
  await waitFor(() => expect(send).toHaveBeenCalledTimes(1));
  const [text, blocks] = send.mock.calls[0] ?? [];
  expect(text).toBe("Der Export hängt.");
  expect(JSON.stringify(blocks)).not.toContain(VIDEO.profile);
  expect(await screen.findByText("reel.mp4")).toBeTruthy();
});
