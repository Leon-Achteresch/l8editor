import { message as askUser } from "@tauri-apps/plugin-dialog";
import { waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAiActivityStore } from "@/stores/ai-activity-store";
import { useProjectStore } from "@/stores/project-store";
import { useRecordingStore } from "@/stores/recording-store";
import { answerInvoke, createFakeStudio, showOpenProject } from "../test/fake-studio";
import type { FakeStudio } from "../types/studio-test-backend";
import { findMeta } from "./studio-lists";

const mocks = vi.hoisted(() => ({ invoke: vi.fn(), events: new Map<string, (event: { payload: unknown }) => void>(), toast: vi.fn() }));
vi.mock("@tauri-apps/api/core", () => ({ invoke: mocks.invoke, isTauri: () => true, Channel: class { onmessage: (event: unknown) => void = () => undefined; } }));
vi.mock("@tauri-apps/api/event", () => ({ emit: async () => undefined, listen: async (name: string, handler: (event: { payload: unknown }) => void) => { mocks.events.set(name, handler); return () => undefined; } }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ message: vi.fn(), save: vi.fn(async () => null), open: vi.fn() }));
vi.mock("@/lib/toast", () => ({ toast: Object.assign(mocks.toast, { error: mocks.toast, info: mocks.toast, success: mocks.toast, warning: mocks.toast }) }));

const CODEX = { profile: "codex", model: "default", local: false, address: null, recipient: { key: "codex", name: "OpenAI (ChatGPT)" } } as const;
const ROOM = { running: 1, most: 3, freeMemoryGb: 12, mayStart: true };

let studio: FakeStudio;
let store: typeof import("./studio-store").useStudioStore;
const state = () => store.getState();
const settle = () => new Promise((resolve) => { setTimeout(resolve, 30); });
const engineCalls = () => studio.calls.filter(([name]) => name.startsWith("file.")).map(([name]) => name);

function startVideo(text: string) {
  state().newThread();
  state().changeDraft({ text });
  state().send();
  return state().activeThreadId ?? "";
}

async function turn(count: number) {
  await waitFor(() => expect(studio.turns).toHaveLength(count));
  return studio.turns[count - 1];
}

const STARTED = { type: "started", asked: { role: "user", content: [{ type: "text", text: "Bau die Eröffnung" }] } };
const tell = (name: string, payload: unknown) => mocks.events.get(name)?.({ payload });

beforeEach(async () => {
  localStorage.clear();
  studio = createFakeStudio();
  studio.capacity = ROOM;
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

describe("answers beside the open project", () => {
  it("starts a second video in the background without touching the open project", async () => {
    const a = startVideo("Video A");
    const first = await turn(1);
    const before = engineCalls().length;
    const b = startVideo("Video B");
    const second = await turn(2);
    expect([first.studio.place, second.studio.place]).toEqual(["app", "background"]);
    expect(engineCalls()).toHaveLength(before);
    expect(second.studio.thread).toBe(b);
    expect(state().runningThreadIds.toSorted()).toEqual([a, b].toSorted());
    second.emit({ type: "text", text: "Szene eins" });
    await waitFor(() => expect(state().background[b]?.live.text).toBe("Szene eins"));
    expect(state().run?.live.text).toBe("");
    second.finish();
    await waitFor(() => expect(state().background[b]).toBeUndefined());
    expect(state().threads[b]?.versions).toHaveLength(1);
    expect(state().run?.thread).toBe(a);
    expect(studio.calls.some(([name, args]) => name === "studio_version_create" && (args as { thread: string }).thread === b)).toBe(false);
    first.finish();
    await waitFor(() => expect(state().run).toBeNull());
  });

  it("hands files of a background message to Rust instead of importing them", async () => {
    startVideo("Video A");
    await turn(1);
    state().newThread();
    state().changeDraft({ text: "Mit Clip", files: ["C:/Roh/clip.mp4"] });
    state().send();
    const second = await turn(2);
    expect(second.studio.files).toEqual(["C:/Roh/clip.mp4"]);
    expect(studio.calls.some(([name]) => name === "file.import")).toBe(false);
  });

  it("waits when Rust has no room and goes on by itself in the app", async () => {
    studio.capacity = { ...ROOM, freeMemoryGb: 2, mayStart: false };
    startVideo("Video A");
    const first = await turn(1);
    const b = startVideo("Video B");
    await settle();
    expect(studio.turns).toHaveLength(1);
    expect(state().queuedThreadIds).toEqual([b]);
    first.finish();
    expect((await turn(2)).studio.place).toBe("app");
  });

  it("never runs more answers than Rust allows", async () => {
    startVideo("Video A");
    await turn(1);
    startVideo("Video B");
    await turn(2);
    startVideo("Video C");
    await turn(3);
    const d = startVideo("Video D");
    await settle();
    expect(studio.turns).toHaveLength(3);
    expect(state().queuedThreadIds).toEqual([d]);
  });

  it("keeps two chats of one project one after the other", async () => {
    const a = startVideo("Video A");
    const first = await turn(1);
    const project = state().threads[a]?.project ?? null;
    state().newThread(project);
    state().changeDraft({ text: "Zweiter Chat" });
    state().send();
    await settle();
    expect(studio.turns).toHaveLength(1);
    first.finish();
    expect((await turn(2)).studio.thread).not.toBe(a);
  });

  it("does not open the project in a second engine while the app still has it open", async () => {
    startVideo("Video A");
    (await turn(1)).finish();
    await waitFor(() => expect(state().run).toBeNull());
    const old = studio.path;
    showOpenProject(studio);
    startVideo("Video B");
    await turn(2);
    state().newThread(old);
    state().changeDraft({ text: "Noch etwas" });
    state().send();
    await settle();
    expect(studio.turns).toHaveLength(2);
    showOpenProject(studio);
    expect((await turn(3)).studio.place).toBe("background");
  });

  it("stops only the chat it was asked to stop and keeps the approvals apart", async () => {
    const a = startVideo("Video A");
    await turn(1);
    const b = startVideo("Video B");
    await turn(2);
    const request = { id: "frage", tool: "export_video", args: {}, expires_in_ms: 60_000 };
    tell("ai:confirm", { ...request, thread: b });
    expect(state().waitingThreadIds).toEqual([b]);
    tell("ai:confirm", { ...request, id: "alt" });
    expect(state().waitingThreadIds.toSorted()).toEqual([a, b].toSorted());
    state().stop();
    await waitFor(() => expect(state().background[b]).toBeUndefined());
    expect(state().run?.thread).toBe(a);
    expect(state().approvals.map((approval) => approval.thread)).toEqual([a]);
  });

  it("gives the message back to its queue when the background engine does not start", async () => {
    startVideo("Video A");
    await turn(1);
    const b = startVideo("Video B");
    (await turn(2)).fail("Die zweite Engine startet nicht.");
    await waitFor(() => expect(state().problems[b]?.message).toContain("zweite Engine"));
    expect(state().threads[b]?.queue[0]?.state).toBe("failed");
    expect(state().threads[b]?.transcript.messages).toEqual([]);
  });

  it("waits quietly when Rust refuses a place after all", async () => {
    startVideo("Video A");
    const first = await turn(1);
    const b = startVideo("Video B");
    const refused = await turn(2);
    const path = state().threads[b]?.project ?? "";
    studio.broken.set(path, "missing");
    refused.fail("studio-capacity");
    await waitFor(() => expect(state().background[b]).toBeUndefined());
    expect(state().threads[b]?.project).toBeNull();
    expect(state().problems[b]).toBeUndefined();
    expect(state().threads[b]?.queue[0]?.state).toBe("planned");
    await settle();
    expect(studio.turns).toHaveLength(2);
    first.finish();
    await waitFor(() => expect(studio.turns).toHaveLength(3), { timeout: 5_000 });
    expect(studio.turns[2]?.studio.thread).toBe(b);
    expect(studio.turns[2]?.studio.place).toBe("app");
    expect(studio.calls).toContainEqual(["file.saveAs", { path }]);
    expect(studio.calls.filter(([name, args]) => name === "studio_project_create" && (args as { name: string }).name === "Video B")).toHaveLength(1);
  });

  it("names a file the background could not read and sends without it, keeping the others", async () => {
    startVideo("Video A");
    await turn(1);
    state().newThread();
    state().changeDraft({ text: "Mit Schrift", files: ["C:/Schriften/Fraunces.ttf", "C:/Roh/weg.mp4"] });
    state().send();
    const b = state().activeThreadId ?? "";
    const second = await turn(2);
    expect(second.studio).toMatchObject({ thread: b, place: "background", files: ["C:/Schriften/Fraunces.ttf", "C:/Roh/weg.mp4"] });
    expect(studio.calls.some(([name]) => name === "studio_fonts_add")).toBe(false);
    second.fail("„weg.mp4“ ist nicht mehr da.");
    await waitFor(() => expect(state().problems[b]).toEqual({ kind: "import", message: "„weg.mp4“ ist nicht mehr da.", files: ["C:/Roh/weg.mp4"] }));
    state().sendWithoutFiles();
    expect((await turn(3)).studio.files).toEqual(["C:/Schriften/Fraunces.ttf"]);
  });

  it("offers to point to a project file the background no longer finds", async () => {
    startVideo("Video A");
    await turn(1);
    const b = startVideo("Video B");
    (await turn(2)).fail("Die Projektdatei „Video B.ecproj“ ist nicht mehr da. Vielleicht wurde sie umbenannt oder verschoben.");
    await waitFor(() => expect(state().problems[b]?.kind).toBe("missing"));
  });

  it("gives the message back when it is stopped while the background engine still opens", async () => {
    startVideo("Video A");
    await turn(1);
    const b = startVideo("Video B");
    await turn(2);
    studio.opening = true;
    studio.broken.set(state().threads[b]?.project ?? "", "missing");
    state().stop();
    await waitFor(() => expect(state().threads[b]).toBeUndefined());
    expect(state().problems).toEqual({});
    expect(state()).toMatchObject({ activeThreadId: null, newThreadProject: null, draft: { text: "Video B" } });
  });

  it("starts the message sent with Jetzt senden before the one it interrupts while the background engine still opens", async () => {
    startVideo("Video A");
    await turn(1);
    const b = startVideo("Video B");
    await turn(2);
    state().changeDraft({ text: "Lieber in Blau" });
    state().send();
    studio.opening = true;
    state().sendNow(state().threads[b]?.queue.at(-1)?.id ?? "");
    const next = await turn(3);
    expect(JSON.stringify(next.messages.at(-1))).toContain("Lieber in Blau");
    expect(state().threads[b]?.queue.map(({ text }) => text)).toEqual(["Lieber in Blau", "Video B"]);
  });

  it("holds the queue and keeps the notice when a background answer could not be saved into the project", async () => {
    startVideo("Video A");
    await turn(1);
    const b = startVideo("Video B");
    const second = await turn(2);
    state().changeDraft({ text: "Und noch ein Schluss" });
    state().send();
    const notice = "Das Projekt war gesperrt. Dein Stand liegt als Version 1 im Chat.";
    second.finish({ background: { asked: { role: "user", content: [{ type: "text", text: "Video B" }] }, version: null, problem: notice } });
    await waitFor(() => expect(state().problems[b]?.message).toBe(notice));
    await settle();
    expect(studio.turns).toHaveLength(2);
    expect(state().threads[b]?.queue).toMatchObject([{ text: "Und noch ein Schluss", state: "stopped" }]);
    expect(state().problems[b]?.message).toBe(notice);
  });

  it("asks again by itself when only the memory was short, and says so meanwhile", async () => {
    startVideo("Video A");
    await turn(1);
    studio.capacity = { ...ROOM, freeMemoryGb: 1.5, mayStart: false };
    vi.useFakeTimers();
    try {
      startVideo("Video B");
      await vi.advanceTimersByTimeAsync(100);
      expect(state().shortOfMemory).toBe(true);
      studio.capacity = ROOM;
      await vi.advanceTimersByTimeAsync(9_000);
      expect(studio.turns).toHaveLength(1);
      await vi.advanceTimersByTimeAsync(2_000);
    } finally { vi.useRealTimers(); }
    expect((await turn(2)).studio.place).toBe("background");
    expect(state().shortOfMemory).toBe(false);
  });

  it("does not stop the other answer for Jetzt senden while there is room", async () => {
    studio.capacity = { ...ROOM, mayStart: false };
    const a = startVideo("Video A");
    await turn(1);
    const b = startVideo("Video B");
    await settle();
    studio.capacity = ROOM;
    state().sendNow(state().threads[b]?.queue[0]?.id ?? "");
    expect((await turn(2)).studio).toMatchObject({ thread: b, place: "background" });
    expect(state().run).toMatchObject({ thread: a, stopping: false });
  });

  it("lets other projects be answered while the old chat uses the open one", async () => {
    useAiActivityStore.getState().begin("chat");
    const a = startVideo("Video A");
    expect((await turn(1)).studio).toMatchObject({ thread: a, place: "background" });
    expect(useAiActivityStore.getState().owner).toBe("chat");
  });
});

describe("subagents", () => {
  const event = (child: string, step: unknown, title = "Szene eins") => tell("studio:child", { parent: state().run?.thread, call: "ruf", child, title, event: step });

  it("lists each one under its chat, shows it live and keeps it afterwards", async () => {
    const a = startVideo("Drei Szenen");
    const main = await turn(1);
    main.emit({ type: "message", message: { role: "assistant", content: [{ type: "tool_use", id: "ruf", name: "delegate", input: { tasks: [{ title: "Szene eins", task: "Bau die Eröffnung" }] } }] } });
    event("kind", STARTED);
    expect(state().run?.live.messages).toEqual([]);
    event("kind", { type: "message", message: { role: "assistant", content: [{ type: "tool_use", id: "s", name: "code_scene", input: { action: "preview" } }] } });
    expect(findMeta(state().projects, "kind")).toMatchObject({ title: "Szene eins", parent: { thread: a, call: "ruf" }, project: state().threads[a]?.project });
    expect(state().runningThreadIds).toContain("kind");
    event("kind", { type: "result", result: { type: "tool_result", tool_use_id: "s", content: "{}", image: "ERSTES" } });
    event("kind", { type: "message", message: { role: "assistant", content: [{ type: "tool_use", id: "t", name: "code_scene", input: { action: "preview" } }] } });
    event("kind", { type: "result", result: { type: "tool_result", tool_use_id: "t", content: "{}", image: "LETZTES" } });
    expect(state().background.kind?.live.messages).toEqual([]);
    await waitFor(() => expect(state().background.kind?.live.messages).toHaveLength(4));
    event("kind", { type: "text", text: "Steht." });
    event("kind", { type: "ended", state: "done", error: null, scenes: [], seconds: 1 });
    expect(state().runningThreadIds).toEqual([a]);
    const talk = state().threads.kind?.transcript.messages ?? [];
    expect(talk[0]).toEqual(STARTED.asked);
    expect(talk.flatMap(({ content }) => content).flatMap((block) => block.type === "tool_result" ? [block.image] : [])).toEqual([undefined, "LETZTES"]);
    expect(talk.at(-1)).toEqual({ role: "assistant", content: [{ type: "text", text: "Steht." }] });
    expect(state().threads.kind?.answers).toHaveLength(1);
    expect(studio.threads.has("kind")).toBe(false);
    main.finish();
    await waitFor(() => expect(state().run).toBeNull());
  });

  it("stops one alone and reports a failure only there", async () => {
    startVideo("Zwei Szenen");
    const main = await turn(1);
    event("eins", STARTED);
    event("zwei", STARTED);
    void state().stopThread("eins");
    expect(studio.calls).toContainEqual(["ai_cancel", { id: "eins" }]);
    expect(studio.calls).not.toContainEqual(["ai_cancel", { id: main.id }]);
    event("eins", { type: "ended", state: "stopped", error: null, scenes: [], seconds: 1 });
    event("zwei", { type: "ended", state: "failed", error: "Kein Kontingent mehr.", scenes: [], seconds: 1 });
    expect(state().problems.eins).toBeUndefined();
    expect(state().problems.zwei).toBeDefined();
    expect(state().run?.stopping).toBe(false);
  });

  it("ends those still running when their chat ends", async () => {
    startVideo("Eine Szene");
    const main = await turn(1);
    event("kind", STARTED);
    main.finish();
    await waitFor(() => expect(state().run).toBeNull());
    expect(state().runningThreadIds).toEqual([]);
  });
});

describe("deleting with a way back", () => {
  it("hides the chat with its subagents at once, brings both back and deletes only after the wait", async () => {
    const a = startVideo("Video A");
    const main = await turn(1);
    tell("studio:child", { parent: a, call: "ruf", child: "kind", title: "Szene", event: STARTED });
    tell("studio:child", { parent: a, call: "ruf", child: "kind", title: "Szene", event: { type: "ended", state: "done", error: null, scenes: [], seconds: 1 } });
    main.finish();
    await waitFor(() => expect(state().run).toBeNull());
    state().deleteThreads([a]);
    expect(state().projects).toEqual([]);
    expect(state().activeThreadId).toBeNull();
    const undo = mocks.toast.mock.calls.at(-1)?.[1].action.onClick;
    undo();
    await waitFor(() => expect(findMeta(state().projects, a)).toBeDefined());
    expect(findMeta(state().projects, "kind")).toBeDefined();
    expect(state().threads[a]?.transcript.messages).toHaveLength(2);
    const deleted = () => studio.calls.filter(([name]) => name === "studio_thread_delete").map(([, args]) => (args as { id: string }).id);
    state().deleteThreads([a]);
    const closing = mocks.toast.mock.calls.at(-1)?.[1];
    await settle();
    expect(deleted()).toEqual([]);
    closing.onAutoClose();
    closing.onDismiss();
    closing.action.onClick();
    await waitFor(() => expect(deleted()).toEqual(["kind", a]));
    expect(state().projects).toEqual([]);
  });
});

describe("two chats side by side", () => {
  it("swaps the focus with its draft and counts both as seen", async () => {
    const a = startVideo("Video A");
    const first = await turn(1);
    const b = startVideo("Video B");
    const second = await turn(2);
    state().changeDraft({ text: "Entwurf B" });
    await state().openBeside(a);
    expect(state().beside).toEqual({ thread: a, project: null, side: "right" });
    state().focusBeside();
    expect(state()).toMatchObject({ activeThreadId: a, beside: { thread: b, side: "left" } });
    expect(state().draft.text).toBe("");
    first.finish();
    second.finish();
    await waitFor(() => expect(state().runningThreadIds).toEqual([]));
    expect([state().threads[a]?.unread, state().threads[b]?.unread]).toEqual([false, false]);
    await state().openThread(b);
    expect(state().draft.text).toBe("Entwurf B");
    expect(state().beside).toEqual({ thread: a, project: null, side: "right" });
  });
});
