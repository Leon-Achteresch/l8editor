import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Input } from "@/components/ui/input";
import { MotionProvider } from "@/providers/motion-provider";
import { StudioComposer } from "../chat/StudioComposer";
import { EMPTY_DRAFT } from "../lib/studio-drafts";
import { initialStudioData } from "../lib/studio-state";
import { useStudioStore } from "../lib/studio-store";
import { sampleThread } from "../test/studio-samples";
import type { StudioAiTarget } from "../types/studio-ai-target";
import type { StudioProvider } from "../types/studio-provider";
import { cancelVoice, LONGEST_MS, NOTHING_HEARD, RECORDING_FULL } from "./lib/voice-session";
import { useVoiceStore } from "./lib/voice-store";

const mocks = vi.hoisted(() => ({
  invoke: vi.fn(), openMicrophone: vi.fn(), closeMicrophone: vi.fn(), decodeRecording: vi.fn(), toast: vi.fn(),
  models: { installed: false, busy: false },
}));
vi.mock("@tauri-apps/api/core", () => ({ invoke: mocks.invoke, isTauri: () => false, Channel: class {} }));
vi.mock("@/editor/recording/lib/recording-source", () => ({ openMicrophone: mocks.openMicrophone, closeMicrophone: mocks.closeMicrophone, decodeRecording: mocks.decodeRecording }));
vi.mock("@/editor/recording/lib/level-reader", () => ({ readLevels: () => ({ read: () => ({ peak: 0.2, level: 0.5 }), close: () => undefined }) }));
vi.mock("@/lib/toast", () => ({ toast: Object.assign(mocks.toast, { error: mocks.toast, info: mocks.toast }) }));
vi.mock("../chat/StudioModelPicker", () => ({ StudioModelPicker: () => null }));
vi.mock("@/editor/lib/engine", () => ({ engineCall: async (command: string) => {
  if (command === "speech.model.download") { mocks.models.busy = true; return null; }
  const { installed, busy } = mocks.models;
  return { models: [{ id: "whisper-small", name: "Whisper", size: 966_000_000, installed, recommended: true }], busy: busy ? "whisper-small" : null, progress: null, error: null };
} }));

const RATE = 16_000;
const STREAM = {} as MediaStream;
const spoken = Float32Array.from({ length: RATE * 2 }, (_, at) => (Math.floor(at / 4_000) % 2 ? 0.2 : 0.0005) * Math.sin(at / 9));
const quiet = Float32Array.from({ length: RATE * 2 }, (_, at) => 0.0006 * Math.sin(at / 9));

class FakeRecorder {
  state: "inactive" | "recording" = "inactive";
  ondataavailable: ((event: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  start() { this.state = "recording"; }
  stop() { this.state = "inactive"; this.ondataavailable?.({ data: new Blob(["ton"]) }); this.onstop?.(); }
}

const send = vi.fn();
let hear: (id: string) => Promise<string>;
const dictations = () => mocks.invoke.mock.calls.filter(([command]) => command === "studio_dictation");

function Composer() {
  const input = useRef<HTMLTextAreaElement>(null);
  return <MotionProvider><StudioComposer provider={{} as StudioProvider} input={input} onManageStyles={() => undefined} /></MotionProvider>;
}

const field = () => screen.queryByRole<HTMLTextAreaElement>("combobox", { name: "Nachricht" });
const bar = () => screen.queryByRole("group", { name: "Spracheingabe" });
const draft = () => useStudioStore.getState().draft.text;
const switchTo = (id: string | null) => act(() => useStudioStore.setState((state) => ({ activeThreadId: id, draft: state.drafts[id ?? "new"] ?? EMPTY_DRAFT })));
const press = (type: "keyDown" | "keyUp") => fireEvent[type](window, { key: "O", ctrlKey: true, shiftKey: true });

async function listen(user = userEvent.setup()) {
  await user.click(screen.getByRole("button", { name: "Nachricht sprechen" }));
  await screen.findByRole("timer");
  return user;
}

beforeEach(() => {
  vi.stubGlobal("MediaRecorder", FakeRecorder);
  Object.assign(mocks.models, { installed: false, busy: false });
  mocks.openMicrophone.mockReset().mockResolvedValue(STREAM);
  mocks.closeMicrophone.mockReset();
  mocks.decodeRecording.mockReset().mockResolvedValue(spoken);
  mocks.toast.mockReset();
  hear = async () => "Mach den Titel größer.";
  mocks.invoke.mockReset().mockImplementation(async (command: string, _body: unknown, options?: { headers: Record<string, string> }) =>
    command === "studio_dictation" ? hear(options?.headers["x-dictation-id"] ?? "") : null);
  send.mockReset().mockReturnValue(true);
  useStudioStore.setState({ ...initialStudioData(), send, target: { id: "codex", local: false } as unknown as StudioAiTarget });
  useVoiceStore.setState({}, true);
});

afterEach(() => { act(() => { cancelVoice("new"); cancelVoice("b"); }); vi.useRealTimers(); });

describe("speaking a message", () => {
  it("listens at once, sends with Enter and gives the field back", async () => {
    render(<Composer />);
    const user = await listen();
    expect(field()).toBeNull();
    expect(mocks.invoke.mock.calls.map(([command]) => command)).toEqual(["studio_dictation_prepare"]);
    await waitFor(() => expect(document.activeElement).toBe(bar()));
    send.mockImplementation(() => { expect(draft()).toBe("Mach den Titel größer."); return true; });
    await user.keyboard("{Enter}");
    await waitFor(() => expect(send).toHaveBeenCalledTimes(1));
    expect(mocks.closeMicrophone).toHaveBeenCalledWith(STREAM);
    expect(bar()).toBeNull();
    expect(document.activeElement).toBe(field());
    const [, body, options] = dictations()[0];
    expect(new TextDecoder().decode((body as Uint8Array).slice(0, 4))).toBe("RIFF");
    expect(options.headers["x-dictation-language"]).toBe("de");
  });

  it("puts the words behind what is already written and keeps the attachments", async () => {
    useStudioStore.getState().changeDraft({ text: "Bitte:", files: ["C:\\clip.mp4"] });
    render(<Composer />);
    const user = await listen();
    expect(screen.getByText("Bitte:")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Text" }));
    await waitFor(() => expect(field()?.value).toBe("Bitte: Mach den Titel größer."));
    expect(field()?.selectionStart).toBe(field()?.value.length);
    expect(useStudioStore.getState().draft.files).toEqual(["C:\\clip.mp4"]);
    expect(send).not.toHaveBeenCalled();
  });

  it("leaves the focus where the user types when the text arrives", async () => {
    let answer: (text: string) => void = () => undefined;
    hear = () => new Promise((resolve) => { answer = resolve; });
    render(<><Composer /><Input aria-label="Notiz" /></>);
    const user = await listen();
    await user.click(screen.getByRole("button", { name: "Text" }));
    await waitFor(() => expect(dictations()).toHaveLength(1));
    const note = screen.getByRole("textbox", { name: "Notiz" });
    await user.type(note, "Titel");
    await act(async () => answer("Gesprochen"));
    expect(field()?.value).toBe("Gesprochen");
    expect(document.activeElement).toBe(note);
  });

  it("throws the recording away with Escape", async () => {
    useStudioStore.getState().changeDraft({ text: "Bleibt" });
    render(<Composer />);
    const user = await listen();
    await user.keyboard("{Escape}");
    expect(field()?.value).toBe("Bleibt");
    expect(mocks.closeMicrophone).toHaveBeenCalledWith(STREAM);
    expect(dictations()).toHaveLength(0);
  });

  it("stops the recognition with Escape and ignores what still comes", async () => {
    let answer: (text: string) => void = () => undefined;
    hear = () => new Promise((resolve) => { answer = resolve; });
    render(<Composer />);
    const user = await listen();
    await user.keyboard("{Enter}");
    await waitFor(() => expect(dictations()).toHaveLength(1));
    expect(screen.getByText("Sprache wird erkannt …")).toBeTruthy();
    await user.keyboard("{Escape}");
    expect(mocks.invoke).toHaveBeenCalledWith("ai_cancel", { id: dictations()[0][2].headers["x-dictation-id"] });
    await act(async () => answer("Zu spät"));
    expect(draft()).toBe("");
    expect(send).not.toHaveBeenCalled();
  });

  it("keeps the text in its own chat when the user moves on", async () => {
    useStudioStore.setState({ threads: { b: { ...sampleThread("b", null, 1), transcript: { messages: [], pendingResults: [], local: false }, queue: [], versions: [], answers: [] } } });
    render(<Composer />);
    await listen();
    act(() => useStudioStore.setState({ activeThreadId: "b", draft: { ...useStudioStore.getState().draft, text: "Anderer Chat" } }));
    await waitFor(() => expect(useStudioStore.getState().drafts.new?.text).toBe("Mach den Titel größer."));
    expect(field()?.value).toBe("Anderer Chat");
    expect(send).not.toHaveBeenCalled();
  });
});

describe("the shortcut", () => {
  it("starts with a tap, keeps listening and finishes with a second tap", async () => {
    render(<Composer />);
    press("keyDown");
    press("keyUp");
    await screen.findByRole("timer");
    expect(dictations()).toHaveLength(0);
    press("keyDown");
    press("keyUp");
    await waitFor(() => expect(field()?.value).toBe("Mach den Titel größer."));
    expect(send).not.toHaveBeenCalled();
  });

  it("sends on release after it was held", async () => {
    render(<Composer />);
    const now = vi.spyOn(performance, "now").mockReturnValue(1_000);
    press("keyDown");
    await screen.findByRole("timer");
    now.mockReturnValue(3_000);
    fireEvent.keyDown(window, { key: "O", ctrlKey: true, shiftKey: true, repeat: true });
    press("keyUp");
    now.mockRestore();
    await waitFor(() => expect(send).toHaveBeenCalledTimes(1));
    expect(mocks.openMicrophone).toHaveBeenCalledTimes(1);
  });
});

describe("letting go before the microphone is open", () => {
  it("records nothing after the shortcut was held", async () => {
    let open: (stream: MediaStream) => void = () => undefined;
    mocks.openMicrophone.mockImplementation(() => new Promise((resolve) => { open = resolve; }));
    render(<Composer />);
    const now = vi.spyOn(performance, "now").mockReturnValue(1_000);
    press("keyDown");
    expect(await screen.findByText("Mikrofon wird geöffnet …")).toBeTruthy();
    now.mockReturnValue(2_000);
    press("keyUp");
    now.mockRestore();
    expect(bar()).toBeNull();
    await act(async () => open(STREAM));
    expect(bar()).toBeNull();
    expect(mocks.closeMicrophone).toHaveBeenCalledWith(STREAM);
    expect(dictations()).toHaveLength(0);
  });
});

describe("when it does not work out", () => {
  it("says so instead of inventing text when only silence was recorded", async () => {
    mocks.decodeRecording.mockResolvedValue(quiet);
    render(<Composer />);
    const user = await listen();
    await user.keyboard("{Enter}");
    expect(await screen.findByText(NOTHING_HEARD)).toBeTruthy();
    expect(dictations()).toHaveLength(0);
    expect(send).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Noch einmal sprechen" }));
    await screen.findByRole("timer");
    expect(screen.queryByText(NOTHING_HEARD)).toBeNull();
  });

  it.each([
    ["NotFoundError", /Kein Mikrofon gefunden/],
    ["NotAllowedError", /Kein Zugriff auf das Mikrofon/],
    ["NotReadableError", /von einem anderen Programm benutzt/],
  ])("explains %s", async (name, message) => {
    mocks.openMicrophone.mockRejectedValue(new DOMException("", name));
    render(<Composer />);
    await userEvent.setup().click(screen.getByRole("button", { name: "Nachricht sprechen" }));
    expect(await screen.findByText(message)).toBeTruthy();
    expect(field()).not.toBeNull();
  });

  it("forgets the error once a message was sent, and only then", async () => {
    mocks.decodeRecording.mockResolvedValue(quiet);
    render(<Composer />);
    const user = await listen();
    await user.click(screen.getByRole("button", { name: "Text" }));
    await screen.findByText(NOTHING_HEARD);
    act(() => useStudioStore.getState().changeDraft({ text: "Getippt" }));
    send.mockReturnValueOnce(false);
    fireEvent.submit(screen.getByRole("form", { name: "Nachricht schreiben" }));
    expect(screen.getByText(NOTHING_HEARD)).toBeTruthy();
    fireEvent.submit(screen.getByRole("form", { name: "Nachricht schreiben" }));
    expect(screen.queryByText(NOTHING_HEARD)).toBeNull();
  });

  it("keeps the recording after an error and recognises it again", async () => {
    hear = async () => { throw "Die Sprache ließ sich nicht erkennen."; };
    render(<Composer />);
    const user = await listen();
    await user.keyboard("{Enter}");
    await screen.findByText("Die Sprache ließ sich nicht erkennen.");
    hear = async () => "Jetzt aber";
    await user.click(screen.getByRole("button", { name: "Noch einmal versuchen" }));
    await waitFor(() => expect(send).toHaveBeenCalledTimes(1));
    expect(draft()).toBe("Jetzt aber");
    expect(mocks.openMicrophone).toHaveBeenCalledTimes(1);
  });

  it("offers the missing model, keeps the recording and goes on after the download", async () => {
    hear = async () => { if (mocks.models.installed) return "Endlich"; throw "speech-model-missing"; };
    render(<Composer />);
    const user = await listen();
    await user.keyboard("{Enter}");
    await user.click(await screen.findByRole("button", { name: /Laden/ }));
    Object.assign(mocks.models, { installed: true, busy: false });
    await waitFor(() => expect(send).toHaveBeenCalledTimes(1), { timeout: 4_000 });
    expect(draft()).toBe("Endlich");
    expect(mocks.openMicrophone).toHaveBeenCalledTimes(1);
  });

  it("keeps a waiting recording while the user speaks in another chat", async () => {
    hear = async () => { if (mocks.models.installed) return "Aus dem ersten Chat"; throw "speech-model-missing"; };
    useStudioStore.setState({ threads: { b: { ...sampleThread("b", null, 1), transcript: { messages: [], pendingResults: [], local: false }, queue: [], versions: [], answers: [] } } });
    render(<Composer />);
    const user = await listen();
    await user.keyboard("{Enter}");
    await screen.findByRole("button", { name: /Laden/ });
    switchTo("b");
    expect(bar()).toBeNull();
    await listen(user);
    mocks.models.installed = true;
    hear = async () => "Aus dem zweiten Chat";
    await user.click(screen.getByRole("button", { name: "Text" }));
    await waitFor(() => expect(field()?.value).toBe("Aus dem zweiten Chat"));
    hear = async () => "Aus dem ersten Chat";
    switchTo(null);
    await user.click(await screen.findByRole("button", { name: "Weitermachen" }));
    await waitFor(() => expect(useStudioStore.getState().drafts.new?.text).toBe("Aus dem ersten Chat"));
    expect(useStudioStore.getState().drafts.b?.text).toBe("Aus dem zweiten Chat");
    expect(mocks.openMicrophone).toHaveBeenCalledTimes(2);
  });

  it("keeps a recording that was not recognised while the user speaks in another chat", async () => {
    hear = async () => { throw "Die Sprache ließ sich nicht erkennen."; };
    useStudioStore.setState({ threads: { b: { ...sampleThread("b", null, 1), transcript: { messages: [], pendingResults: [], local: false }, queue: [], versions: [], answers: [] } } });
    render(<Composer />);
    const user = await listen();
    await user.click(screen.getByRole("button", { name: "Text" }));
    await screen.findByRole("button", { name: "Noch einmal versuchen" });
    switchTo("b");
    expect(screen.queryByRole("button", { name: "Noch einmal versuchen" })).toBeNull();
    await listen(user);
    await user.keyboard("{Escape}");
    switchTo(null);
    hear = async () => "Doch noch";
    await user.click(await screen.findByRole("button", { name: "Noch einmal versuchen" }));
    await waitFor(() => expect(useStudioStore.getState().drafts.new?.text).toBe("Doch noch"));
  });

  it("ends after five minutes and keeps the text in the field", async () => {
    vi.useFakeTimers();
    render(<Composer />);
    fireEvent.click(screen.getByRole("button", { name: "Nachricht sprechen" }));
    await act(async () => { await vi.advanceTimersByTimeAsync(LONGEST_MS - 1_000); });
    expect(screen.getByRole("timer").textContent).toBe("4:59");
    await act(async () => { await vi.advanceTimersByTimeAsync(1_000); });
    expect(field()?.value).toBe("Mach den Titel größer.");
    expect(mocks.toast).toHaveBeenCalledWith(RECORDING_FULL);
    expect(send).not.toHaveBeenCalled();
  });
});
