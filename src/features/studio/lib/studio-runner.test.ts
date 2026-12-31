import { message as askUser } from "@tauri-apps/plugin-dialog";
import { waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { STOPPED_NOTE } from "@/features/ai-chat/lib/chat-notes";
import type { ChatMessage } from "@/features/ai-chat/types/ai-chat";
import { useAiActivityStore } from "@/stores/ai-activity-store";
import { useProjectStore } from "@/stores/project-store";
import { useRecordingStore } from "@/stores/recording-store";
import { finishedTurns, turnChunks } from "../chat/lib/studio-turns";
import { answerInvoke, createFakeStudio, showOpenProject } from "../test/fake-studio";
import type { FakeStudio } from "../types/studio-test-backend";
import type { StudioThread } from "../types/studio-thread";
import { asksBeforeSharing } from "./studio-local-talk";
import { RESTARTED_NOTE, SPEECH_NOTE } from "./studio-messages";
import { readContext } from "./studio-context-block";

const mocks = vi.hoisted(() => ({ invoke: vi.fn(), events: new Map<string, (event: { payload: unknown }) => void>(), emit: vi.fn(async () => undefined), toast: vi.fn() }));
vi.mock("@tauri-apps/api/core", () => ({ invoke: mocks.invoke, isTauri: () => true, Channel: class { onmessage: (event: unknown) => void = () => undefined; } }));
vi.mock("@tauri-apps/api/event", () => ({ emit: mocks.emit, listen: async (name: string, handler: (event: { payload: unknown }) => void) => { mocks.events.set(name, handler); return () => undefined; } }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ message: vi.fn(), save: vi.fn(async () => null), open: vi.fn() }));
vi.mock("@/lib/toast", () => ({ toast: Object.assign(mocks.toast, { error: mocks.toast, info: mocks.toast, success: mocks.toast, warning: mocks.toast }) }));

const CODEX = { profile: "codex", model: "default", local: false, address: null, recipient: { key: "codex", name: "OpenAI (ChatGPT)" } } as const;
const CLAUDE = { profile: "claude", model: "sonnet", local: false, address: null, recipient: { key: "claude", name: "Anthropic (Claude)" } } as const;
const OLLAMA = { profile: "ollama", model: "qwen3:8b", local: true, address: "http://localhost:11434/v1", recipient: null } as const;
const OWN = { profile: "custom", model: "m", local: true, address: "http://localhost:8000/v1", recipient: null } as const;

let studio: FakeStudio;
let store: typeof import("./studio-store").useStudioStore;

const state = () => store.getState();
const texts = (messages: ChatMessage[]) => messages.flatMap((message) => message.content).flatMap((block) => block.type === "text" ? [block.text] : []);
const active = () => state().threads[state().activeThreadId ?? ""];

function write(text: string) {
  state().changeDraft({ text });
  return state().send();
}

async function turn(count: number) {
  await waitFor(() => expect(studio.turns).toHaveLength(count));
  return studio.turns[count - 1];
}

async function idle() {
  await waitFor(() => expect(state().run).toBeNull());
}

function storedThread(patch: Partial<StudioThread>): StudioThread {
  return { id: "alt", project: "C:\\Videos\\Alt\\Alt.ecproj", title: "Alt", createdAt: 1, updatedAt: 1, archived: false, unread: false, pinned: false, order: null, parent: null, transcript: { messages: [], pendingResults: [], local: false }, queue: [], versions: [], answers: [], ...patch };
}

beforeEach(async () => {
  localStorage.clear();
  studio = createFakeStudio();
  mocks.invoke.mockImplementation((command: string, args: Record<string, unknown> = {}) => answerInvoke(studio, command, args));
  vi.mocked(askUser).mockImplementation(async () => studio.dialog);
  useAiActivityStore.setState({ owner: null });
  useProjectStore.setState({ path: null, epoch: 1, userEpoch: null });
  useRecordingStore.setState({ recording: false });
  vi.resetModules();
  vi.doMock("@/stores/ai-activity-store", () => ({ useAiActivityStore }));
  vi.doMock("@/stores/project-store", () => ({ useProjectStore }));
  vi.doMock("@/stores/recording-store", () => ({ useRecordingStore }));
  store = (await import("./studio-store")).useStudioStore;
  state().setTarget(CODEX);
  state().setWatching(true);
});

afterEach(() => { window.dispatchEvent(new Event("pagehide")); mocks.invoke.mockReset(); mocks.toast.mockReset(); mocks.events.clear(); });

describe("sending", () => {
  it("creates the project, asks the AI and keeps transcript and version", async () => {
    expect(write("Mach ein Intro für mein Café")).toBe(true);
    const answer = await turn(1);
    expect(answer.project).toBe("C:\\Videos\\Mach ein Intro für mein Café\\Mach ein Intro für mein Café.ecproj");
    expect(active()?.project).toBe(answer.project);
    expect(answer.studio).toEqual({ thread: state().activeThreadId, place: "app", files: [], approval: "ask", effort: null, plan: false, address: null, recipient: "codex" });
    answer.finish();
    await idle();
    expect(texts(active()?.transcript.messages ?? [])).toEqual(["Mach ein Intro für mein Café", "Fertig."]);
    expect(active()?.versions).toHaveLength(1);
    expect(active()?.answers[0]?.end).toBe(2);
    expect(studio.threads.get(active()?.id ?? "")?.queue).toEqual([]);
    expect(useAiActivityStore.getState().owner).toBeNull();
  });

  it("sends once when the user presses Enter twice", async () => {
    state().changeDraft({ text: "Titel rot" });
    expect([state().send(), state().send()]).toEqual([true, false]);
    (await turn(1)).finish();
    await idle();
    expect(studio.turns).toHaveLength(1);
  });

  it("imports dropped files itself and hands over item numbers", async () => {
    state().changeDraft({ text: "", files: ["C:\\Roh\\clip.mp4", "C:\\Roh\\musik.mp3"] });
    state().send();
    const answer = await turn(1);
    const context = readContext(texts(answer.messages)[0] ?? "");
    expect(context?.media.map(({ item, kind, audio }) => ({ item, kind, audio }))).toEqual([{ item: 1, kind: "video", audio: true }, { item: 2, kind: "audio", audio: true }]);
    expect(active()?.title).toBe("clip");
    answer.finish();
    await idle();
  });

  it("builds the context when the message runs, not when it was queued", async () => {
    write("Eins");
    const first = await turn(1);
    state().changeDraft({ text: "Zwei", notes: [{ id: "n", comp: 7, from: 1, to: null, x: null, y: null, text: "größer" }], layers: [{ comp: 7, layer: 3, name: "Alt" }, { comp: 7, layer: 9, name: "Weg" }] });
    state().send();
    studio.items = [{ id: 7, name: "Haupt", type: "Composition", layers: 1 }];
    studio.layers = { 7: [{ id: 3, name: "Neu" }] };
    first.finish();
    const second = await turn(2);
    const context = readContext(texts(second.messages).find((text) => text.startsWith("Studio-Kontext:")) ?? "");
    expect(context?.layers[0]?.name).toBe("Neu");
    expect(context?.layers[1]?.hint).toBeTruthy();
    expect(context?.notes[0]?.hint).toBeUndefined();
    second.finish();
    await idle();
  });
});

describe("unsaved work in the editor", () => {
  it("gives the message back when the user cancels, without creating anything", async () => {
    studio.path = "C:\\Eigenes.ecproj";
    studio.dirty = true;
    studio.dialog = "Abbrechen";
    write("Neues Video bitte");
    await idle();
    expect(state().draft.text).toBe("Neues Video bitte");
    expect(state().activeThreadId).toBeNull();
    expect(state().projects).toEqual([]);
    expect(studio.path).toBe("C:\\Eigenes.ecproj");
    expect(studio.dirty).toBe(true);
    expect(studio.calls.some(([name]) => name === "studio_project_create" || name === "file.newProject")).toBe(false);
    await waitFor(() => expect(studio.threads.size).toBe(0));
  });

  it("saves the open project before it opens another one", async () => {
    studio.path = "C:\\Eigenes.ecproj";
    studio.dirty = true;
    write("Los");
    (await turn(1)).finish();
    await idle();
    const names = studio.calls.map(([name]) => name);
    expect(names.indexOf("file.save")).toBeGreaterThan(-1);
    expect(names.indexOf("file.save")).toBeLessThan(names.indexOf("file.newProject"));
  });

  it("stops when another project is opened while the AI works", async () => {
    write("Los");
    const answer = await turn(1);
    showOpenProject(studio);
    studio.path = "C:\\Fremd.ecproj";
    studio.epoch += 1;
    showOpenProject(studio);
    await idle();
    expect(studio.calls.some(([name, args]) => name === "ai_cancel" && (args as { id: string }).id === answer.id)).toBe(true);
    expect(studio.calls.some(([name]) => name === "studio_version_create")).toBe(false);
    expect(state().problems[active()?.id ?? ""]?.kind).toBe("project");
  });
});

describe("stopping", () => {
  it("returns the message when stopped while the project is being created", async () => {
    let release = () => undefined as void;
    studio.holding.set("project.summary", new Promise<void>((resolve) => { release = resolve; }));
    write("Zu früh");
    await waitFor(() => expect(state().run?.phase).toBe("preparing"));
    state().stop();
    release();
    await idle();
    expect(studio.turns).toHaveLength(0);
    expect(state().draft.text).toBe("Zu früh");
  });

  it("gives text and files back to the new video when stopped during the import", async () => {
    let release = () => undefined as void;
    studio.holding.set("file.import", new Promise<void>((resolve) => { release = resolve; }));
    state().changeDraft({ text: "Schneide das", files: ["C:\\Roh\\a.mp4", "C:\\Roh\\b.mp4"] });
    state().send();
    await waitFor(() => expect(studio.calls.some(([name]) => name === "file.import")).toBe(true));
    const started = state().activeThreadId ?? "";
    studio.threads.set("alt", storedThread({}));
    state().stop();
    await state().openThread("alt");
    release();
    await idle();
    expect(state().activeThreadId).toBe("alt");
    expect(state().threads[started]).toBeUndefined();
    state().newThread();
    expect(state().draft).toMatchObject({ text: "Schneide das", files: ["C:\\Roh\\a.mp4", "C:\\Roh\\b.mp4"], media: [] });
    expect(state().newThreadProject).toBeNull();
  });

  it("keeps what the user typed while the first message was being prepared", async () => {
    let release = () => undefined as void;
    studio.holding.set("project.summary", new Promise<void>((resolve) => { release = resolve; }));
    write("Erste Bitte");
    await waitFor(() => expect(state().run?.phase).toBe("preparing"));
    state().changeDraft({ text: "Und danach größer" });
    state().stop();
    release();
    await idle();
    expect(state().activeThreadId).toBeNull();
    expect(state().draft.text).toBe("Erste Bitte\n\nUnd danach größer");
  });

  it("starts the message sent now, not the one whose files were still being imported", async () => {
    let release = () => undefined as void;
    studio.holding.set("file.import", new Promise<void>((resolve) => { release = resolve; }));
    state().changeDraft({ text: "Eins", files: ["C:\\Roh\\a.mp4"] });
    state().send();
    await waitFor(() => expect(studio.calls.some(([name]) => name === "file.import")).toBe(true));
    write("Zwei");
    state().sendNow(active()?.queue.at(-1)?.id ?? "");
    release();
    const first = await turn(1);
    expect(texts(first.messages).at(-1)).toBe("Zwei");
    first.finish();
    expect(texts((await turn(2)).messages).at(-1)).toBe("Eins");
    studio.turns[1]?.finish();
    await idle();
  });

  it("gives the message back when stopped while its broken files are checked", async () => {
    let release = () => undefined as void;
    studio.holding.set("studio_media_check", new Promise<void>((resolve) => { release = resolve; }));
    studio.broken.set("C:\\Roh\\weg.mp4", "missing");
    state().changeDraft({ text: "Schneide das", files: ["C:\\Roh\\weg.mp4"] });
    state().send();
    await waitFor(() => expect(studio.calls.some(([name]) => name === "studio_media_check")).toBe(true));
    state().stop();
    release();
    await idle();
    expect(state().problems).toEqual({});
    expect(state().draft).toMatchObject({ text: "Schneide das", files: ["C:\\Roh\\weg.mp4"] });
  });

  it("keeps a chat whose project has no other chat, so its message can be found again", async () => {
    studio.failing.set("file.import", "Kein Zugriff");
    state().changeDraft({ text: "Schneide das", files: ["C:\\Roh\\a.mp4"] });
    state().send();
    await idle();
    const id = state().activeThreadId ?? "";
    studio.failing.clear();
    let release = () => undefined as void;
    studio.holding.set("project.summary", new Promise<void>((resolve) => { release = resolve; }));
    state().retry();
    await waitFor(() => expect(state().run?.phase).toBe("preparing"));
    state().stop();
    state().newThread();
    release();
    await idle();
    await state().openThread(id);
    expect(state().draft).toMatchObject({ text: "Schneide das", files: ["C:\\Roh\\a.mp4"] });
  });

  it("keeps the stopped request visible, saves its state and holds the queue", async () => {
    write("Eins");
    const answer = await turn(1);
    write("Zwei");
    state().stop();
    await idle();
    answer.emit({ type: "text", text: "zu spät" });
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(texts(active()?.transcript.messages ?? [])).toEqual(["Eins", STOPPED_NOTE]);
    expect(active()?.versions).toHaveLength(1);
    expect(active()?.queue.map((message) => message.state)).toEqual(["stopped"]);
    expect(state().run).toBeNull();
    state().resumeQueue();
    expect(texts((await turn(2)).messages).at(-1)).toBe("Zwei");
    studio.turns[1]?.finish();
    await idle();
  });

  it("sends a queued message now: stops, keeps the partial state as a version, then starts", async () => {
    write("Eins");
    await turn(1);
    write("Zwei");
    write("Drei");
    state().sendNow(active()?.queue.at(-1)?.id ?? "");
    const next = await turn(2);
    expect(texts(next.messages)).toEqual(["Eins", STOPPED_NOTE, "Drei"]);
    expect(studio.versions).toHaveLength(1);
    next.finish();
    expect(texts((await turn(3)).messages).at(-1)).toBe("Zwei");
    studio.turns[2]?.finish();
    await idle();
  });
});

describe("messages after a stop", () => {
  it("runs a message that was sent while the stopped answer still ends", async () => {
    write("Eins");
    await turn(1);
    write("Zwei");
    let release = () => undefined as void;
    studio.holding.set("studio_version_create", new Promise<void>((resolve) => { release = resolve; }));
    state().stop();
    await waitFor(() => expect(state().run?.phase).toBe("saving"));
    write("Drei");
    release();
    expect(texts((await turn(2)).messages).at(-1)).toBe("Drei");
    expect(active()?.queue.map((message) => [message.text, message.state])).toEqual([["Drei", "running"], ["Zwei", "stopped"]]);
    studio.turns[1]?.finish();
    await idle();
  });

  it("still sends a held message now while the stopped answer ends", async () => {
    write("Eins");
    await turn(1);
    write("Zwei");
    let release = () => undefined as void;
    studio.holding.set("studio_version_create", new Promise<void>((resolve) => { release = resolve; }));
    state().stop();
    expect(active()?.queue.at(-1)?.state).toBe("stopped");
    await waitFor(() => expect(state().run?.phase).toBe("saving"));
    state().sendNow(active()?.queue.at(-1)?.id ?? "");
    release();
    expect(texts((await turn(2)).messages).at(-1)).toBe("Zwei");
    studio.turns[1]?.finish();
    await idle();
  });

  it("holds what was planned before a failure, not what comes after it", async () => {
    write("Eins");
    const answer = await turn(1);
    write("Zwei");
    let release = () => undefined as void;
    studio.holding.set("studio_version_create", new Promise<void>((resolve) => { release = resolve; }));
    answer.finish({ error: "Die Verbindung brach ab." });
    await waitFor(() => expect(state().run?.phase).toBe("saving"));
    write("Drei");
    release();
    expect(texts((await turn(2)).messages).at(-1)).toBe("Drei");
    studio.turns[1]?.finish();
    await idle();
    expect(active()?.queue.map((message) => [message.text, message.state])).toEqual([["Zwei", "stopped"]]);
  });
});

describe("while an answer runs", () => {
  it("shows the progress of a long step until its result arrives", async () => {
    write("Exportiere");
    const answer = await turn(1);
    answer.emit({ type: "progress", text: "Video wird exportiert", share: 0.4 });
    await waitFor(() => expect(state().run?.progress?.share).toBe(0.4));
    answer.emit({ type: "result", result: { type: "tool_result", tool_use_id: "x", content: "{}" } });
    await waitFor(() => expect(state().run?.progress).toBeNull());
    answer.finish();
    await idle();
  });

  it("asks again to stop when the first request came too early", async () => {
    write("Los");
    const answer = await turn(1);
    const cancel = vi.fn();
    mocks.invoke.mockImplementation((command: string, args: Record<string, unknown> = {}) => {
      if (command !== "ai_cancel") return answerInvoke(studio, command, args);
      cancel();
      return cancel.mock.calls.length === 1 ? Promise.resolve(false) : answerInvoke(studio, command, args);
    });
    state().stop();
    await waitFor(() => expect(state().run).toBeNull(), { timeout: 3_000 });
    expect(cancel).toHaveBeenCalledTimes(2);
    expect(answer.id).toBe(studio.turns[0]?.id);
  });

  it("follows the project when the user saves it under a new name", async () => {
    write("Los");
    const answer = await turn(1);
    showOpenProject(studio);
    studio.path = "C:\\Neu.ecproj";
    showOpenProject(studio);
    expect(active()?.project).toBe("C:\\Neu.ecproj");
    expect(state().run?.stopping).toBe(false);
    answer.finish();
    await idle();
  });
});

describe("several chats", () => {
  it("answers one after the other across two projects", async () => {
    write("Video A");
    const first = await turn(1);
    const a = state().activeThreadId ?? "";
    state().newThread();
    write("Video B");
    const b = state().activeThreadId ?? "";
    expect(studio.turns).toHaveLength(1);
    expect(state().queuedThreadIds).toEqual([b]);
    await state().openThread(a);
    first.emit({ type: "text", text: "Ich baue" });
    await waitFor(() => expect(state().run?.live.text).toBe("Ich baue"));
    first.finish();
    const second = await turn(2);
    expect(second.project).toContain("Video B");
    expect(second.studio.thread).toBe(b);
    second.finish();
    await idle();
    expect(state().threads[a]?.unread).toBe(false);
    expect(state().threads[b]?.unread).toBe(true);
    expect(askUser).not.toHaveBeenCalled();
  });

  it("deletes the running chat, drops its answer and goes on with the next", async () => {
    write("Video A");
    const answer = await turn(1);
    const a = state().activeThreadId ?? "";
    state().newThread();
    write("Video B");
    state().deleteThreads([a]);
    answer.emit({ type: "text", text: "spät" });
    expect(state().threads[a]).toBeUndefined();
    expect(state().projects.flatMap((project) => project.threads).some((thread) => thread.id === a)).toBe(false);
    (await turn(2)).finish();
    await idle();
    expect(state().threads[a]).toBeUndefined();
  });

  it("waits while the chat in the editor answers", async () => {
    useAiActivityStore.getState().begin("chat");
    write("Los");
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(state().run).toBeNull();
    expect(active()?.queue).toHaveLength(1);
    useAiActivityStore.getState().end("chat");
    (await turn(1)).finish();
    await idle();
  });
});

describe("while a voice-over is recorded", () => {
  const replacing = new Set(["file.newProject", "file.open", "studio_version_restore", "studio_thread_fork", "studio_project_create"]);
  const replaced = () => studio.calls.filter(([name]) => replacing.has(name)).map(([name]) => name);

  it("keeps the message queued and starts by itself when the recording ends", async () => {
    useRecordingStore.getState().setRecording(true);
    write("Neues Video");
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(replaced()).toEqual([]);
    expect(state().run).toBeNull();
    expect(active()?.queue.map((message) => message.state)).toEqual(["planned"]);
    expect(useAiActivityStore.getState().owner).toBeNull();
    useRecordingStore.getState().setRecording(false);
    (await turn(1)).finish();
    await idle();
  });

  it("does not go on to another project when a running answer ends", async () => {
    write("Video A");
    const first = await turn(1);
    state().newThread();
    write("Video B");
    useRecordingStore.getState().setRecording(true);
    const before = replaced().length;
    first.finish();
    await idle();
    expect(replaced()).toHaveLength(before);
    expect(active()?.queue).toHaveLength(1);
    useRecordingStore.getState().setRecording(false);
    const second = await turn(2);
    expect(second.project).toContain("Video B");
    second.finish();
    await idle();
  });

  it("waits when the recording starts while the message is being prepared", async () => {
    let release = () => undefined as void;
    studio.holding.set("project.summary", new Promise<void>((resolve) => { release = resolve; }));
    write("Gerade noch");
    await waitFor(() => expect(state().run?.phase).toBe("preparing"));
    useRecordingStore.getState().setRecording(true);
    release();
    await idle();
    expect(replaced()).toEqual([]);
    expect(state().draft.text).toBe("");
    expect(active()?.queue.map((message) => [message.text, message.state])).toEqual([["Gerade noch", "planned"]]);
    useRecordingStore.getState().setRecording(false);
    (await turn(1)).finish();
    await idle();
  });

  it("waits when the recording starts while the project folder is created, and uses that folder later", async () => {
    let release = () => undefined as void;
    studio.holding.set("studio_project_create", new Promise<void>((resolve) => { release = resolve; }));
    write("Gerade noch");
    await waitFor(() => expect(studio.calls.some(([name]) => name === "studio_project_create")).toBe(true));
    useRecordingStore.getState().setRecording(true);
    release();
    await idle();
    expect(state().problems).toEqual({});
    expect(replaced()).toEqual(["studio_project_create"]);
    expect(active()?.queue.map((message) => message.state)).toEqual(["planned"]);
    useRecordingStore.getState().setRecording(false);
    (await turn(1)).finish();
    await idle();
    expect(studio.calls.filter(([name]) => name === "studio_project_create")).toHaveLength(1);
  });

  it("refuses to bring back or fork a version", async () => {
    write("Los");
    (await turn(1)).finish();
    await idle();
    const before = replaced().length;
    useRecordingStore.getState().setRecording(true);
    await state().restoreVersion("v1");
    await state().forkVersion("v1");
    expect(replaced()).toHaveLength(before);
    expect(mocks.toast).toHaveBeenCalledTimes(2);
    expect(mocks.toast).toHaveBeenCalledWith("Beende zuerst die Tonaufnahme.", expect.anything());
    expect(state().run).toBeNull();
  });
});

describe("drafts of new chats", () => {
  const A = "C:\\Videos\\Urlaub\\Urlaub.ecproj";
  const B = "C:\\Videos\\Kunde\\Kunde.ecproj";
  const clip = (item: number, name: string) => ({ item, name, kind: "video" as const, seconds: 12, width: 1920, height: 1080, audio: true });

  it("keeps one draft per project, so nothing of one project is sent for another", () => {
    state().newThread(A);
    state().changeDraft({ text: "Urlaub kürzen", media: [clip(1, "urlaub.mp4")] });
    state().newThread(B);
    expect(state().draft).toMatchObject({ text: "", media: [] });
    state().newThread();
    expect(state().draft.text).toBe("");
    state().newThread(A.toLowerCase().replaceAll("\\", "/"));
    expect(state().draft).toMatchObject({ text: "Urlaub kürzen", media: [{ name: "urlaub.mp4" }] });
  });

  it("does not take another file for a mentioned one just because the number fits", async () => {
    studio.path = B;
    studio.items = [{ id: 1, name: "kundenlogo.mp4", type: "Video", size: [1920, 1080], duration: 12 }];
    state().newThread(B);
    state().changeDraft({ text: "Kürzen", media: [clip(1, "urlaub.mp4")] });
    state().send();
    const answer = await turn(1);
    const context = readContext(texts(answer.messages)[0] ?? "");
    expect(context?.media[0]).toMatchObject({ name: "urlaub.mp4" });
    expect(context?.media[0]?.hint).toBeTruthy();
    answer.finish();
    await idle();
  });

  it("adds to an unsent draft when a talk moves to a new chat", async () => {
    studio.threads.set("alt", storedThread({ project: A }));
    state().newThread(A);
    state().changeDraft({ text: "Schon getippt", files: ["C:\\a.mp4"] });
    await state().openThread("alt");
    state().changeDraft({ text: "Aus dem langen Chat" });
    state().continueInNewThread();
    expect(state()).toMatchObject({ activeThreadId: null, newThreadProject: A });
    expect(state().draft).toMatchObject({ text: "Aus dem langen Chat\n\nSchon getippt", files: ["C:\\a.mp4"] });
    expect(state().drafts.alt).toBeUndefined();
  });
});

describe("chats in the list", () => {
  it("marks the shown chat as read when the user comes back to the studio", async () => {
    write("Los");
    const answer = await turn(1);
    state().setWatching(false);
    answer.finish();
    await idle();
    expect(active()?.unread).toBe(true);
    state().setWatching(true);
    expect(active()?.unread).toBe(false);
    expect(studio.calls).toContainEqual(["studio_thread_update", { id: active()?.id, patch: { unread: false } }]);
  });

  it("keeps a new name and the archive state while the chat is still being read", async () => {
    studio.threads.set("alt", storedThread({ title: "Alter Name" }));
    let release = () => undefined as void;
    studio.holding.set("studio_thread_load", new Promise<void>((resolve) => { release = resolve; }));
    await state().loadProjects();
    await waitFor(() => expect(studio.calls.some(([name]) => name === "studio_thread_load")).toBe(true));
    await state().renameThread("alt", "Neuer Name");
    await state().archiveThread("alt", true);
    release();
    await waitFor(() => expect(state().threads.alt).toBeDefined());
    expect(state().threads.alt).toMatchObject({ title: "Neuer Name", archived: true });
    expect(state().projects[0]?.threads[0]).toMatchObject({ title: "Neuer Name", archived: true });
  });
});

describe("failures", () => {
  it("keeps the error when saving again has to wait for another chat", async () => {
    write("Los");
    const answer = await turn(1);
    studio.failing.set("studio_version_create", "Der Datenträger ist voll");
    answer.finish();
    await idle();
    const failed = state().activeThreadId ?? "";
    state().newThread();
    write("Anderes Video");
    const other = await turn(2);
    await state().openThread(failed);
    state().retry();
    await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith("Gerade läuft eine Antwort. Versuch es danach noch einmal."));
    expect(state().problems[failed]?.kind).toBe("version");
    studio.failing.clear();
    other.finish();
    await idle();
    state().retry();
    await waitFor(() => expect(state().problems[failed]).toBeUndefined());
  });

  it("forgets the error with the message that failed", async () => {
    studio.failing.set("file.import", "Datei nicht lesbar");
    for (const settle of ["removeQueued", "editQueued"] as const) {
      state().changeDraft({ text: "Schneide", files: ["C:\\a.mp4"] });
      state().send();
      await waitFor(() => expect(active()?.queue[0]?.state).toBe("failed"));
      await idle();
      state()[settle](active()?.queue[0]?.id ?? "");
      expect(state().problems).toEqual({});
      expect(active()?.queue).toEqual([]);
    }
    expect(studio.turns).toHaveLength(0);
  });

  it("goes on once, however often the user asks while another chat runs", async () => {
    write("Los");
    (await turn(1)).fail("Die Verbindung brach ab.");
    await idle();
    const failed = state().activeThreadId ?? "";
    state().newThread();
    write("Anderes Video");
    const other = await turn(2);
    await state().openThread(failed);
    state().retry();
    state().retry();
    expect(active()?.queue.map((message) => message.kind)).toEqual(["continue"]);
    other.finish();
    (await turn(3)).finish();
    await idle();
    expect(studio.turns).toHaveLength(3);
  });

  it("keeps the message when an import fails and does not import the good file twice", async () => {
    studio.failing.set("file.import", "Datei nicht lesbar");
    state().changeDraft({ text: "Schneide", files: ["C:\\a.mp4"] });
    state().send();
    await idle();
    expect(state().problems[active()?.id ?? ""]).toMatchObject({ kind: "import", message: "„a.mp4“ konnte nicht gelesen werden." });
    expect(active()?.queue[0]).toMatchObject({ state: "failed", text: "Schneide", files: ["C:\\a.mp4"] });
    studio.failing.clear();
    state().retry();
    const answer = await turn(1);
    expect(studio.items).toHaveLength(1);
    answer.finish();
    await idle();
    expect(state().failedThreadIds).toEqual([]);
  });

  it("names every file that did not work, keeps the good ones and sends without the others", async () => {
    const lost = "C:\\Roh\\weg.mp4";
    studio.broken = new Map([[lost, "missing"], ["C:\\Roh\\notiz.txt", "unsupported"], ["C:\\Roh\\leer.mp4", "empty"]]);
    state().changeDraft({ text: "Schneide", files: [lost, "C:\\Roh\\gut.mp4", "C:\\Roh\\notiz.txt", "C:\\Roh\\leer.mp4"] });
    state().send();
    await idle();
    expect(state().problems[active()?.id ?? ""]).toEqual({ kind: "import", message: [
      "„weg.mp4“ ist nicht mehr da.", "„notiz.txt“ hat ein Format, das l8editor nicht kennt.", "„leer.mp4“ ist leer.",
    ].join("\n") });
    expect(active()?.queue[0]?.context.media.map((media) => media.name)).toEqual(["gut.mp4"]);
    state().sendWithoutFiles();
    const answer = await turn(1);
    expect(readContext(texts(answer.messages)[0] ?? "")?.media.map((media) => media.name)).toEqual(["gut.mp4"]);
    expect(state().problems[active()?.id ?? ""]).toBeUndefined();
    answer.finish();
    await idle();
  });

  it("says that the project file is gone and goes on with the file the user points to", async () => {
    const project = "C:\\Videos\\Alt\\Alt.ecproj";
    for (const id of ["alt", "zweiter"]) studio.threads.set(id, storedThread({ id, project }));
    await state().loadProjects();
    await state().openThread("alt");
    studio.missing.add(project);
    write("Mach weiter");
    await idle();
    expect(state().problems.alt).toEqual({ kind: "missing", message: "Die Projektdatei „Alt.ecproj“ ist nicht mehr da. Vielleicht wurde sie umbenannt oder verschoben." });
    await state().moveProject(project, "C:\\Videos\\Neu\\Neu.ecproj");
    expect(studio.calls.filter(([name]) => name === "studio_thread_update").map(([, args]) => args)).toEqual(["zweiter", "alt"].map((id) => ({ id, patch: { project: "C:\\Videos\\Neu\\Neu.ecproj" } })));
    state().resumeQueue();
    const answer = await turn(1);
    expect(answer.project).toBe("C:\\Videos\\Neu\\Neu.ecproj");
    answer.finish();
    await idle();
  });

  it("moves the unsent text of a new chat along and frees the other chats of the project", async () => {
    const [from, to] = ["C:\\Videos\\Alt\\Alt.ecproj", "C:\\Videos\\Neu\\Neu.ecproj"];
    for (const id of ["alt", "zweiter"]) studio.threads.set(id, storedThread({ id, project: from }));
    await state().loadProjects();
    state().newThread(from);
    state().changeDraft({ text: "Noch nicht gesendet" });
    studio.missing.add(from);
    for (const id of ["alt", "zweiter"]) {
      await state().openThread(id);
      write(`Bitte an ${id}`);
      await idle();
      expect(state().problems[id]?.kind).toBe("missing");
    }
    await state().moveProject(from, to);
    expect(state().problems).toEqual({});
    expect(state().threads.zweiter?.queue.map((message) => message.state)).toEqual(["stopped"]);
    state().newThread(to);
    expect(state().draft.text).toBe("Noch nicht gesendet");
    state().newThread(from);
    expect(state().draft.text).toBe("");
  });

  it("goes on from the last version when the project file is gone and takes the message along", async () => {
    const project = "C:\\Videos\\Alt\\Alt.ecproj";
    studio.threads.set("alt", storedThread({ project, versions: [{ id: "v1", number: 1, createdAt: 1, end: 0, image: null }] }));
    await state().loadProjects();
    await state().openThread("alt");
    studio.missing.add(project);
    write("Mach weiter");
    await idle();
    await state().forkVersion("v1");
    expect(state().activeThreadId).toBe("fork");
    expect(state().draft.text).toBe("Mach weiter");
    expect(state().threads.alt?.queue).toEqual([]);
    expect(state().problems.alt).toBeUndefined();
  });

  it("shows the state before the first change as soon as the first version is kept", async () => {
    studio.originals = [{ id: "v0", number: 0, createdAt: 1, end: 1, image: null }];
    write("Los");
    (await turn(1)).finish();
    await idle();
    expect(active()?.versions.map((version) => version.number)).toEqual([0, 1]);
    write("Weiter");
    (await turn(2)).finish();
    await idle();
    expect(active()?.versions.map((version) => version.number)).toEqual([0, 1, 2]);
  });

  it("shows hand edits kept before an answer below the answer they followed", async () => {
    write("Los");
    (await turn(1)).finish();
    await idle();
    const byHand = { id: "hand", number: 2, createdAt: 2, end: 2, image: null };
    studio.versions.push(byHand);
    studio.originals = [byHand];
    write("Weiter");
    (await turn(2)).finish();
    await idle();
    const thread = active();
    expect(thread?.versions.map((version) => version.number)).toEqual([1, 2, 3]);
    const turns = thread ? finishedTurns(thread, turnChunks(thread.transcript.messages)) : [];
    expect(turns.map(({ versions }) => versions.map((version) => version.number))).toEqual([[1, 2], [3]]);
  });

  it("reports a failed save, keeps the talk and saves again on demand", async () => {
    write("Los");
    const answer = await turn(1);
    await waitFor(() => expect(studio.threads.size).toBe(1));
    studio.failing.set("studio_thread_save", "Der Datenträger ist voll");
    studio.failing.set("studio_version_create", "Der Datenträger ist voll");
    answer.finish();
    await idle();
    const id = active()?.id ?? "";
    expect(state().problems[id]?.message).toBe("Der Datenträger ist voll");
    expect(texts(active()?.transcript.messages ?? [])).toEqual(["Los", "Fertig."]);
    studio.failing.clear();
    state().retry();
    await idle();
    await waitFor(() => expect(state().problems[id]).toBeUndefined());
    expect(active()?.versions).toHaveLength(1);
    expect(studio.turns).toHaveLength(1);
  });

  it("offers the question again that a background answer lost when the app quit", async () => {
    const question = { id: "verloren", kind: "message", state: "stopped", queuedAt: 1, call: null, text: "Bau die Eröffnung", context: { media: [], notes: [], styles: [], layers: [] }, images: [], files: [], reference: null, plan: false, provider: state().target };
    studio.threads.set("alt", { ...storedThread({ id: "alt", project: "C:\\Videos\\Alt\\Alt.ecproj" }), queue: [question] } as unknown as StudioThread);
    await state().loadProjects();
    await state().openThread("alt");
    expect(studio.turns).toHaveLength(0);
    expect(active()?.queue.map(({ text, state: held }) => [text, held])).toEqual([["Bau die Eröffnung", "stopped"]]);
    state().resumeQueue();
    const answer = await turn(1);
    expect(texts(answer.messages)).toEqual(["Bau die Eröffnung"]);
    answer.finish();
    await idle();
    expect(active()?.queue).toEqual([]);
  });

  it("shows an answer that broke off and asks again without a second bubble", async () => {
    write("Los");
    (await turn(1)).fail("Die Antwort des Anbieters wurde unterbrochen.");
    await idle();
    expect(state().problems[active()?.id ?? ""]?.kind).toBe("answer");
    state().retry();
    const again = await turn(2);
    expect(texts(again.messages)).toEqual(["Los"]);
    again.finish();
    await idle();
  });
});

describe("what leaves the device", () => {
  const online = { ...OWN, local: false, address: "https://ki.example.com/v1", recipient: { key: "custom:https://ki.example.com/v1", name: "ki.example.com" } };
  const moveEndpoint = () => { studio.profiles = studio.profiles.map((known) => known.id === "custom" ? { ...known, baseUrl: online.address } : known); };
  const kindOfProblem = () => state().problems[state().activeThreadId ?? ""]?.kind;
  const asked = () => studio.turns.map(({ profile, studio: { address } }) => [profile, address]);
  const say = async (target: typeof CODEX | typeof CLAUDE | typeof OLLAMA, text: string) => {
    const count = studio.turns.length + 1;
    state().setTarget(target);
    if (!write(text)) return false;
    (await turn(count)).finish();
    await idle();
    return true;
  };

  it("sends every message to the provider that was shown when it was written", async () => {
    write("Für Codex");
    const first = await turn(1);
    state().setTarget(OLLAMA);
    write("Nur für mein Gerät");
    state().setTarget(CODEX);
    first.finish();
    const second = await turn(2);
    expect(asked()).toEqual([["codex", null], ["ollama", OLLAMA.address]]);
    expect(texts(second.messages).at(-1)).toBe("Nur für mein Gerät");
    second.finish();
    await idle();
    expect(studio.turns).toHaveLength(2);
  });

  it.each([["continue", () => state().resumeQueue()], ["send now", () => state().sendNow(active()?.queue[0]?.id ?? "")]])("asks before a message written for this device goes online with %s", async (_, act) => {
    write("Eins");
    await turn(1);
    state().setTarget(OLLAMA);
    write("Privat");
    state().stop();
    await idle();
    state().setTarget(CODEX);
    act();
    await idle();
    expect(studio.turns).toHaveLength(1);
    expect(asksBeforeSharing(state(), active() ?? null)).toBe(true);
    state().shareTalk();
    if (studio.turns.length < 2) state().resumeQueue();
    const next = await turn(2);
    expect(next.profile).toBe("codex");
    expect(texts(next.messages).at(-1)).toBe("Privat");
    next.finish();
    await idle();
  });

  it("asks when a planned private message is sent now while an online answer runs", async () => {
    write("Eins");
    const first = await turn(1);
    state().setTarget(OLLAMA);
    write("Privat");
    state().setTarget(CODEX);
    state().sendNow(active()?.queue.at(-1)?.id ?? "");
    expect(state().run?.stopping).toBe(false);
    first.finish();
    await idle();
    expect(studio.turns).toHaveLength(1);
    expect(asksBeforeSharing(state(), active() ?? null)).toBe(true);
  });

  it("sends nothing when the own endpoint moved online while a message waited", async () => {
    state().setTarget(OWN);
    write("Eins");
    const first = await turn(1);
    write("Privat");
    moveEndpoint();
    first.finish();
    await idle();
    expect(asked()).toEqual([["custom", OWN.address]]);
    expect(kindOfProblem()).toBe("provider");
    expect(active()?.queue.map((message) => [message.text, message.state])).toEqual([["Privat", "failed"]]);
    state().setTarget(online);
    state().retry();
    await idle();
    expect(studio.turns).toHaveLength(1);
    state().shareTalk();
    (await turn(2)).finish();
    await idle();
    expect(asked().at(-1)).toEqual(["custom", online.address]);
  });

  it("checks the provider again at the last moment, and sends nothing when it cannot", async () => {
    let release = () => undefined as void;
    studio.holding.set("project.summary", new Promise<void>((resolve) => { release = resolve; }));
    state().setTarget(OWN);
    write("Privat");
    await waitFor(() => expect(state().run?.phase).toBe("preparing"));
    moveEndpoint();
    release();
    await idle();
    expect(studio.turns).toHaveLength(0);
    expect(kindOfProblem()).toBe("provider");
    studio.failing.set("ai_profiles", "Der System-Schlüsselbund ist nicht verfügbar.");
    state().newThread();
    state().setTarget(CODEX);
    write("Auch nicht");
    await idle();
    expect(studio.turns).toHaveLength(0);
    expect(kindOfProblem()).toBe("provider");
  });

  it("asks again whenever something stayed here since the last consent, for each provider", async () => {
    expect(await say(CLAUDE, "Los")).toBe(true);
    expect(await say(OLLAMA, "Privat")).toBe(true);
    expect(await say(CLAUDE, "Und zurück")).toBe(false);
    state().shareTalk();
    expect(await say(CLAUDE, "Jetzt ja")).toBe(true);
    expect(await say(CLAUDE, "Noch etwas")).toBe(true);
    expect(await say(CODEX, "Anderer Anbieter")).toBe(false);
    expect(await say(OLLAMA, "Wieder privat")).toBe(true);
    expect(await say(CLAUDE, "Und wieder?")).toBe(false);
    expect(active()?.answers.map((answer) => answer.recipient)).toEqual(["claude", null, "claude", "claude", null]);
    expect(studio.turns.map(({ profile }) => profile)).toEqual(["claude", "ollama", "claude", "claude", "ollama"]);
  });

  it("does not send a queued online message after a private one slipped in between", async () => {
    write("Eins");
    const first = await turn(1);
    state().setTarget(OLLAMA);
    write("Privat");
    state().setTarget(CODEX);
    write("Danach");
    first.finish();
    (await turn(2)).finish();
    await idle();
    expect(studio.turns.map(({ profile }) => profile)).toEqual(["codex", "ollama"]);
    expect(kindOfProblem()).toBe("local");
    state().shareTalk();
    (await turn(3)).finish();
    await idle();
    expect(studio.turns.at(-1)?.profile).toBe("codex");
  });

  it("treats what nobody can place as private, also after a restart", async () => {
    const say = (role: "user" | "assistant", text: string): ChatMessage => ({ role, content: [{ type: "text", text }] });
    const answers = [{ end: 2, startedAt: 1, workedUntil: null, finishedAt: 2, recipient: "codex", from: 0 }];
    const messages = [say("user", "Eins"), say("assistant", "Fertig"), say("user", "Privat")];
    studio.threads.set("alt", storedThread({ transcript: { messages, pendingResults: [], local: true }, answers, queue: [{ ...queued("wartet"), provider: OLLAMA }] }));
    await state().openThread("alt");
    expect(write("Weiter")).toBe(false);
    expect(asksBeforeSharing(state(), storedThread({ transcript: { messages: messages.slice(0, 2), pendingResults: [], local: true }, answers }))).toBe(false);
    expect(asksBeforeSharing(state(), storedThread({ queue: [{ ...queued("wartet"), state: "stopped", provider: OLLAMA }] }))).toBe(true);
    state().retry();
    state().resumeQueue();
    await idle();
    expect(studio.turns).toHaveLength(0);
  });

  it("does not hand a private part that nobody could place to a second provider", async () => {
    const say = (role: "user" | "assistant", text: string): ChatMessage => ({ role, content: [{ type: "text", text }] });
    studio.threads.set("alt", storedThread({ transcript: { messages: [say("user", "Privat"), say("assistant", "Abgebrochen")], pendingResults: [], local: true } }));
    await state().openThread("alt");
    expect(write("Weiter")).toBe(false);
    state().shareTalk();
    state().send();
    const answer = await turn(1);
    expect(asksBeforeSharing(state(), active() ?? null)).toBe(false);
    state().setTarget(CLAUDE);
    expect(asksBeforeSharing(state(), active() ?? null)).toBe(true);
    answer.finish();
    await idle();
    expect(asksBeforeSharing(state(), active() ?? null)).toBe(true);
    state().setTarget(CODEX);
    expect(asksBeforeSharing(state(), active() ?? null)).toBe(false);
  });

  it("starts no message that was never bound to a provider", async () => {
    state().setTarget(null);
    studio.threads.set("alt", storedThread({ transcript: { messages: [{ role: "assistant", content: [{ type: "tool_use", id: "q", name: "ask_user", input: { questions: [{ question: "Format?", options: ["Hoch"] }] } }] }], pendingResults: [], local: false } }));
    await state().openThread("alt");
    state().answerCard("q", "Format?: Hoch");
    state().setTarget(CODEX);
    await idle();
    expect(studio.turns).toHaveLength(0);
    expect(active()?.queue.map((message) => [message.state, message.provider])).toEqual([["stopped", null]]);
    state().resumeQueue();
    expect((await turn(1)).profile).toBe("codex");
    studio.turns[0]?.finish();
    await idle();
  });
});

describe("restart and questions", () => {
  it("offers to continue an answer the app was closed in", async () => {
    const call = { type: "tool_use" as const, id: "t1", name: "get_comp", input: {} };
    studio.threads.set("alt", storedThread({
      transcript: { messages: [{ role: "user", content: [{ type: "text", text: "Bau das" }] }, { role: "assistant", content: [call] }], pendingResults: [], local: false },
      queue: [{ ...queued("lief"), state: "running" }, queued("danach")],
    }));
    await state().openThread("alt");
    expect(state().problems.alt?.kind).toBe("interrupted");
    expect(active()?.queue.map(({ id, state: held }) => [id, held])).toEqual([["danach", "stopped"]]);
    expect(studio.turns).toHaveLength(0);
    state().retry();
    const answer = await turn(1);
    expect(answer.project).toBe("C:\\Videos\\Alt\\Alt.ecproj");
    expect(texts(answer.messages)).toEqual(["Bau das", RESTARTED_NOTE]);
    expect(answer.messages.at(-1)?.content[0]).toMatchObject({ type: "tool_result", tool_use_id: "t1", is_error: true });
    answer.finish();
    await idle();
    expect(texts((active()?.transcript.messages) ?? [])).toContain("Fertig.");
  });

  it("marks an interrupted chat in the list before it is opened", async () => {
    studio.threads.set("alt", storedThread({ queue: [{ ...queued("lief"), state: "running" }] }));
    await state().loadProjects();
    await waitFor(() => expect(state().interruptedThreadIds).toEqual(["alt"]));
    expect(state().activeThreadId).toBeNull();
    expect(state().failedThreadIds).toEqual([]);
  });

  it("tells the AI that the speech model is there and closes its open question", async () => {
    write("Schneide das Interview");
    const asked = await turn(1);
    asked.emit({ type: "message", message: { role: "assistant", content: [{ type: "tool_use", id: "frage", name: "ask_user", input: { questions: [] } }] } });
    asked.finish({ messages: [{ role: "assistant", content: [{ type: "tool_use", id: "frage", name: "ask_user", input: { questions: [] } }] }] });
    await idle();
    const id = state().activeThreadId ?? "";
    state().newThread();
    state().continueWithSpeech(id);
    const resumed = await turn(2);
    expect(resumed.studio.thread).toBe(id);
    expect(texts(resumed.messages).at(-1)).toBe(SPEECH_NOTE);
    expect(resumed.messages.at(-1)?.content[0]).toMatchObject({ type: "tool_result", tool_use_id: "frage" });
    resumed.finish();
    await idle();
  });

  it("takes the name the AI gives the video, but never over a name the user chose", async () => {
    const named = { type: "message" as const, message: { role: "assistant" as const, content: [{ type: "tool_use" as const, id: "liste", name: "tasks", input: { name: "Kaffee in fünf Minuten", tasks: [] } }] } };
    write("Mach daraus ein Reel");
    const first = await turn(1);
    first.emit(named);
    await waitFor(() => expect(active()?.title).toBe("Kaffee in fünf Minuten"));
    first.finish();
    await idle();
    state().renameThread(active()?.id ?? "", "Mein Reel");
    write("Kürzer bitte");
    const second = await turn(2);
    second.emit(named);
    second.finish();
    await idle();
    expect(active()?.title).toBe("Mein Reel");
  });

  it("saves what already happened while the answer still runs", async () => {
    write("Los");
    const answer = await turn(1);
    answer.emit({ type: "message", message: { role: "assistant", content: [{ type: "text", text: "Zwischenstand" }] } });
    await waitFor(() => expect(texts(studio.threads.get(active()?.id ?? "")?.transcript.messages ?? [])).toContain("Zwischenstand"), { timeout: 5_000 });
    expect(texts(active()?.transcript.messages ?? [])).toEqual(["Los"]);
    expect(studio.threads.get(active()?.id ?? "")?.queue[0]?.state).toBe("running");
    answer.finish();
    await idle();
  }, 10_000);

  it("waits for the user's answer and hands it over as the result of the question", async () => {
    write("Los");
    const question = { type: "tool_use" as const, id: "frage", name: "ask_user", input: { questions: [] } };
    (await turn(1)).finish({ messages: [{ role: "assistant", content: [question] }] });
    await idle();
    expect(state().waitingThreadIds).toEqual([state().activeThreadId]);
    state().answerCard("frage", "Hochformat");
    const next = await turn(2);
    expect(next.messages.at(-1)?.content).toEqual([{ type: "tool_result", tool_use_id: "frage", content: "Hochformat" }]);
    next.finish();
    await idle();
    expect(state().waitingThreadIds).toEqual([]);
  });

  it("takes one answer to a question, and a new one after the first was removed", async () => {
    write("Los");
    const question = { type: "tool_use" as const, id: "frage", name: "ask_user", input: { questions: [] } };
    (await turn(1)).finish({ messages: [{ role: "assistant", content: [question] }] });
    await idle();
    const asking = state().activeThreadId ?? "";
    state().newThread();
    write("Anderes Video");
    const other = await turn(2);
    await state().openThread(asking);
    state().answerCard("frage", "Hoch");
    state().answerCard("frage", "Quer");
    expect(active()?.queue.map((message) => message.text)).toEqual(["Hoch"]);
    state().removeQueued(active()?.queue[0]?.id ?? "");
    state().answerCard("frage", "Quer");
    other.finish();
    expect((await turn(3)).messages.at(-1)?.content).toEqual([{ type: "tool_result", tool_use_id: "frage", content: "Quer" }]);
    studio.turns[2]?.finish();
    await idle();
    expect(studio.turns).toHaveLength(3);
  });

  it("shows approvals of its own answer and passes the decision on", async () => {
    write("Los");
    const answer = await turn(1);
    mocks.events.get("ai:confirm")?.({ payload: { id: "c1", tool: "save_project", args: {}, expires_in_ms: 60_000 } });
    mocks.events.get("ai:confirm")?.({ payload: { id: "c2", tool: "save_project", args: {}, expires_in_ms: 60_000, origin: "mcp" } });
    expect(state().approvals.map((approval) => approval.request.id)).toEqual(["c1"]);
    expect(state().waitingThreadIds).toEqual([state().activeThreadId]);
    state().answerApproval("c1", true);
    expect(studio.calls.at(-1)).toEqual(["ai_confirm", { id: "c1", approve: true }]);
    expect(state().waitingThreadIds).toEqual([]);
    answer.finish();
    await idle();
  });

  it("brings a version back and tells the AI about it", async () => {
    write("Los");
    (await turn(1)).finish();
    await idle();
    await state().restoreVersion("v1");
    expect(texts(active()?.transcript.messages ?? []).at(-1)).toContain("Version 1 zurückgeholt");
    expect(active()?.versions.map((version) => version.id)).toEqual(["v1", "sicherung"]);
    expect(state().run).toBeNull();
  });
});

function queued(id: string): StudioThread["queue"][number] {
  return { id, kind: "message", state: "planned", queuedAt: 1, call: null, reference: null, text: id, context: { media: [], notes: [], styles: [], layers: [], skills: [], fonts: [] }, images: [], files: [], plan: false, provider: null };
}
