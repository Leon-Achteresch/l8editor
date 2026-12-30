import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createHashHistory, RouterProvider } from "@tanstack/react-router";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { LazyEditor } from "@/editor/shell/LazyEditor";
import { LazyEditorDialogs } from "@/editor/shell/LazyEditorDialogs";
import { LazyEditorPanels } from "@/editor/shell/LazyEditorPanels";
import { EDITOR_DRAFT_COMMIT, EDITOR_SAVED_STATE, isEditorDraftCommit } from "@/editor/lib/editor-draft-commit";
import { mockResizeHitAreas } from "@/editor/layout/test/mock-resize-hit-areas";
import { createLiveValue } from "@/editor/playback/lib/live-value";
import type { Snapshot } from "@/editor/types/editor";
import { useFeedbackStore } from "@/features/feedback/lib/feedback-store";
import { startReport } from "@/features/feedback/lib/start-report";
import { createQueryClient } from "@/lib/query-client";
import { AppProviders } from "@/providers/app-providers";
import { createAppRouter } from "@/router";
import { useAiActivityStore } from "@/stores/ai-activity-store";
import { useChatPanelStore } from "@/stores/chat-panel-store";
import { useRecordingStore } from "@/stores/recording-store";
import { StudioApprovalCard } from "../chat/StudioApprovalCard";
import { useProjectStore } from "@/stores/project-store";
import { useStudioStore } from "../lib/studio-store";
import { FILM, INTRO, NOW, sampleProject, sampleRun, sampleThread, showStudio } from "../test/studio-samples";
import { useStudioLayoutStore } from "./lib/studio-layout-store";
import { LazyStudioPanels } from "./LazyStudioPanels";

vi.mock("../chat/StudioConversation", async () => {
  const { MotionTextarea } = await import("@/components/interaction/MotionTextarea");
  return { StudioConversation: () => <><p>Antwort der KI</p><div className="studio-composer"><MotionTextarea aria-label="Nachricht" /></div></> };
});
const playback = vi.hoisted(() => {
  const listeners = new Set<() => void>();
  const state = { playing: false, error: null as string | null };
  const tell = () => listeners.forEach((listener) => listener());
  return {
    toggle: vi.fn(),
    error: () => state.error,
    fail: (error: string | null) => { state.error = error; tell(); },
    get: () => state.playing,
    set: (playing: boolean) => { state.playing = playing; tell(); },
    subscribe: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
  };
});
vi.mock("@/editor/playback/hooks/use-playback", async (original) => {
  const { usePlayback } = await original<typeof import("@/editor/playback/hooks/use-playback")>();
  const { useSyncExternalStore } = await import("react");
  return { usePlayback: (options: Parameters<typeof usePlayback>[0]) => ({ ...usePlayback(options), playing: useSyncExternalStore(playback.subscribe, playback.get), playbackError: useSyncExternalStore(playback.subscribe, playback.error), togglePlayback: playback.toggle }) };
});

const snapshot = (path: string | null): Snapshot => ({
  project: { path, dirty: false, time: 1, selectedLayers: [1], items: [{ id: 1, name: "Film", type: "Composition" }] },
  comp: { id: 1, name: "Film", width: 1920, height: 1080, duration: 5, frameRate: 25, layers: [{ id: 1, name: "Clip", type: "Footage", in: 0, out: 3, start: 0, stretch: 1 }],
    timelineTracks: [{ id: "v1", name: "Video", kind: "video", layers: [1] }] },
  viewer: [], layer: null,
});
const binding = (command: string, key: string) => ({ key: command, command, label: command, scope: "Application", keys: [key] });
const editorState = {
  snapshot: snapshot(FILM) as Snapshot | null, frame: null, busy: false, running: createLiveValue(false), error: null as string | null, previewRevision: 0, projectGeneration: 0,
  commands: ["edit.clear", "edit.copy", "edit.undo", "edit.selectAll", "edit.duplicate", "file.save", "playback.toggle", "layer.nudge"].map((id) => ({ id, label: id, params: "{}", enabled: true, why: null })),
  bindings: [binding("edit.clear", "Delete"), binding("edit.copy", "Cmd+C"), binding("edit.undo", "Cmd+Z"), binding("edit.selectAll", "Cmd+A"), binding("edit.duplicate", "Cmd+D"), binding("file.save", "Cmd+S"), binding("playback.toggle", "Space"), binding("layer.nudge", "ArrowLeft")],
  execute: vi.fn().mockResolvedValue(true),
};
const editorListeners = new Set<() => void>();
const watchEditor = (listener: () => void) => { editorListeners.add(listener); return () => { editorListeners.delete(listener); }; };
vi.mock("@/editor/hooks/use-editor", async () => {
  const { useSyncExternalStore } = await import("react");
  return { useEditor: () => { useSyncExternalStore(watchEditor, () => editorState.snapshot); return editorState; } };
});
const approval = { request: { id: "c1", tool: "export_video", args: {}, expires_in_ms: 60_000 }, thread: "schnitt", expiresAt: NOW };
let epoch = 0;
function openInEngine(path: string | null) {
  epoch += 1;
  const next = snapshot(path);
  editorState.snapshot = { ...next, project: { ...next.project, epoch } };
  editorListeners.forEach((listener) => listener());
}

beforeAll(() => { Object.defineProperty(document, "execCommand", { configurable: true, value: () => false }); });
beforeAll(() => Promise.all([LazyEditor.preload(), LazyEditorPanels.preload(), LazyEditorDialogs.preload(), LazyStudioPanels.preload()]));
beforeEach(() => {
  mockResizeHitAreas();
  playback.set(false);
  playback.fail(null);
  playback.toggle.mockClear();
  editorState.execute.mockReset().mockResolvedValue(true);
  useRecordingStore.setState({ recording: false });
  useAiActivityStore.setState({ owner: null });
  editorState.snapshot = snapshot(FILM);
  editorState.error = null;
  useChatPanelStore.setState({ open: null });
  useFeedbackStore.setState({ drafts: [], formId: null, request: null, screenshots: {} });
  showStudio([sampleProject("Film", FILM, [sampleThread("schnitt", FILM, 5)]), sampleProject("Intro", INTRO, [sampleThread("logo", INTRO, 9)])]);
  useStudioStore.setState({ openThread: vi.fn(async (id: string) => { useStudioStore.setState({ activeThreadId: id }); }) });
});
const cleanups: (() => void)[] = [];
afterEach(() => { cleanups.splice(0).forEach((run) => run()); window.location.hash = ""; });

async function openApp(path = "/") {
  window.location.hash = path;
  const client = createQueryClient();
  const history = createHashHistory();
  cleanups.push(() => { client.clear(); history.destroy(); });
  const router = createAppRouter(client, history);
  await router.load();
  render(<AppProviders queryClient={client}><RouterProvider router={router} /></AppProviders>);
  await screen.findByRole("group", { name: "Ansicht" });
}
const commands = () => editorState.execute.mock.calls.map(([command]) => command);
const opened = () => editorState.execute.mock.calls.filter(([command]) => command === "file.open").map(([, params]) => params.path);
const activeChat = () => useStudioStore.getState().activeThreadId;
const chooseChat = (name: RegExp) => fireEvent.click(screen.getByRole("treeitem", { name }));
const settle = () => act(async () => { await new Promise((done) => { setTimeout(done, 50); }); });
const openStudio = async () => {
  await openApp("/studio");
  await screen.findByRole("region", { name: "Kompositionsvorschau" });
  await waitFor(() => expect(activeChat()).toBe("schnitt"));
};
const showStudioView = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(screen.getByRole("button", { name: "KI-Studio" }));
  await screen.findByRole("region", { name: "Gespräch" });
};

it("starts in the editor and swaps the panels while the editor state survives", async () => {
  const user = userEvent.setup();
  await openApp();
  expect(screen.getByRole("button", { name: "Editor" }).getAttribute("aria-pressed")).toBe("true");
  await user.click(await screen.findByRole("tab", { name: /Effekte/ }));
  await user.click(screen.getByRole("tab", { name: "Spuren" }));
  await showStudioView(user);
  expect(window.location.hash).toBe("#/studio");
  expect(document.querySelector(".library-panel")).toBeNull();
  expect(screen.getByRole("navigation", { name: "Chatliste" })).toBeTruthy();
  expect(await screen.findByRole("region", { name: "Kompositionsvorschau" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "KI-Chat" })).toBeNull();
  await user.click(screen.getByRole("button", { name: "Editor" }));
  expect((await screen.findByRole("tab", { name: /Effekte/ })).getAttribute("aria-selected")).toBe("true");
  expect(screen.getByRole("tab", { name: "Spuren" }).getAttribute("aria-selected")).toBe("true");
  expect(screen.getByRole("button", { name: "KI-Chat" })).toBeTruthy();
});

it("shows the newest chat of the open project on the first visit", async () => {
  await openApp("/studio");
  await waitFor(() => expect(useStudioStore.getState().activeThreadId).toBe("schnitt"));
});

it("stops the playback when the view changes", async () => {
  const user = userEvent.setup();
  await openApp();
  act(() => playback.set(true));
  await showStudioView(user);
  expect(playback.toggle).toHaveBeenCalledWith("stop");
});

it("hides the old chat without closing it and keeps it for the editor", async () => {
  const user = userEvent.setup();
  await openApp();
  act(() => useChatPanelStore.setState({ open: true }));
  expect(await screen.findByRole("complementary", { name: "KI-Chat" })).toBeTruthy();
  await showStudioView(user);
  expect(screen.queryByRole("complementary", { name: "KI-Chat" })).toBeNull();
  await user.click(screen.getByRole("button", { name: "Editor" }));
  expect(await screen.findByRole("complementary", { name: "KI-Chat" })).toBeTruthy();
});

it("opens the report form in the studio instead of the hidden chat", async () => {
  await openApp("/studio");
  await screen.findByRole("region", { name: "Gespräch" });
  act(() => startReport({ error: "Testfehler" }));
  await waitFor(() => expect(useFeedbackStore.getState().formId).not.toBeNull());
  expect(await screen.findByRole("complementary", { name: /melden/i })).toBeTruthy();
});

it("returns from the settings to the view the user came from", async () => {
  const user = userEvent.setup();
  await openApp();
  await showStudioView(user);
  await user.click(screen.getByRole("button", { name: "Einstellungen" }));
  const back = await screen.findByRole("link", { name: "Zum Studio" });
  expect(screen.queryByRole("group", { name: "Ansicht" })).toBeNull();
  await user.click(back);
  await screen.findByRole("group", { name: "Ansicht" });
  expect(window.location.hash).toBe("#/studio");
  expect(screen.getByRole("button", { name: "KI-Studio" }).getAttribute("aria-pressed")).toBe("true");
});

it("switches the view by shortcut and by command search", async () => {
  const user = userEvent.setup();
  await openApp();
  await user.keyboard("{Control>}{Shift>}b{/Shift}{/Control}");
  await screen.findByRole("region", { name: "Gespräch" });
  await user.click(screen.getByRole("button", { name: "Befehle suchen …" }));
  await user.type(within(await screen.findByRole("dialog", { name: "Befehlszentrale" })).getByRole("combobox"), "Editor öffnen");
  await user.click(await screen.findByRole("option", { name: /Editor öffnen/ }));
  expect(await screen.findByRole("tab", { name: /Effekte/ })).toBeTruthy();
});

it("leads commands of missing panels back to the editor and runs them there", async () => {
  const user = userEvent.setup();
  await openApp("/studio");
  await screen.findByRole("region", { name: "Gespräch" });
  await user.click(screen.getByRole("button", { name: "Befehle suchen …" }));
  await user.type(within(await screen.findByRole("dialog", { name: "Befehlszentrale" })).getByRole("combobox"), "Bibliothek");
  await user.click(await screen.findByRole("option", { name: /^Bibliothek/ }));
  await waitFor(() => expect(document.activeElement?.classList.contains("library-panel")).toBe(true));
});

it("keeps editor shortcuts away from the composer, the conversation and the chat list", async () => {
  const user = userEvent.setup();
  await openApp("/studio");
  const composer = await screen.findByRole("textbox", { name: "Nachricht" });
  await user.click(composer);
  await user.keyboard("v {Delete}{Control>}c{/Control}{Control>}z{/Control}");
  await user.click(screen.getByText("Antwort der KI"));
  await user.keyboard("{Delete}{Control>}c{/Control}");
  act(() => screen.getByRole("tree", { name: "Projekte und Chats" }).focus());
  await user.keyboard("{Delete}");
  expect(commands().filter((command) => String(command).startsWith("edit."))).toEqual([]);
  expect(playback.toggle).not.toHaveBeenCalled();
  await waitFor(() => expect(screen.queryByRole("treeitem", { name: /Chat schnitt/ })).toBeNull());
  await user.keyboard("{Control>}z{/Control}");
  expect(commands()).not.toContain("edit.undo");
});

it("folds the chat list with Ctrl+B, also from the composer, and keeps the typed text", async () => {
  const user = userEvent.setup();
  await openApp("/studio");
  const composer = await screen.findByRole("textbox", { name: "Nachricht" });
  await user.type(composer, "Mach es kürzer");
  await user.keyboard("{Control>}b{/Control}");
  expect(screen.queryByRole("navigation", { name: "Chatliste" })).toBeNull();
  expect(screen.getByRole("textbox", { name: "Nachricht" })).toBe(composer);
  expect(composer).toHaveProperty("value", "Mach es kürzer");
  expect(screen.getByRole("button", { name: "Chatliste" }).getAttribute("aria-pressed")).toBe("false");
  expect(JSON.parse(localStorage.getItem("l8editor:studio-layout") ?? "{}").state).toEqual({ sidebar: false, preview: true, timeline: true });
  await user.click(screen.getByRole("button", { name: "Chatliste" }));
  act(() => screen.getByRole("tree", { name: "Projekte und Chats" }).focus());
  await user.keyboard("{Control>}b{/Control}");
  expect(document.activeElement).toBe(screen.getByRole("region", { name: "Gespräch" }));
});

it("wears its own colours only while the studio is shown", async () => {
  const user = userEvent.setup();
  await openStudio();
  expect(document.documentElement.dataset.view).toBe("studio");
  await user.click(screen.getByRole("button", { name: "Editor" }));
  await screen.findByRole("tab", { name: /Effekte/ });
  expect(document.documentElement.dataset.view).toBeUndefined();
});

it("keeps settings and commands within reach when the chat list is hidden", async () => {
  const user = userEvent.setup();
  await openStudio();
  expect(within(screen.getByRole("navigation", { name: "Chatliste" })).getByRole("button", { name: "Einstellungen" })).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Chatliste" }));
  expect(screen.getAllByRole("button", { name: "Einstellungen" })).toHaveLength(1);
  expect(screen.getAllByRole("button", { name: "Befehle suchen …" })).toHaveLength(1);
});

it("writes into the message field as soon as the user types", async () => {
  await openStudio();
  const composer = screen.getByRole("textbox", { name: "Nachricht" });
  const tree = screen.getByRole("tree", { name: "Projekte und Chats" });
  act(() => tree.focus());
  fireEvent.keyDown(tree, { key: "a", ctrlKey: true });
  fireEvent.keyDown(tree, { key: "ArrowDown" });
  expect(document.activeElement).toBe(tree);
  fireEvent.keyDown(tree, { key: "m" });
  expect(document.activeElement).toBe(composer);
});

it("steps through the chats with Alt and the arrow keys", async () => {
  await openStudio();
  const conversation = screen.getByRole("region", { name: "Gespräch" });
  fireEvent.keyDown(conversation, { key: "ArrowDown", altKey: true });
  await waitFor(() => expect(activeChat()).toBe("logo"));
  fireEvent.keyDown(conversation, { key: "ArrowDown", altKey: true });
  await settle();
  expect(activeChat()).toBe("logo");
  fireEvent.keyDown(conversation, { key: "ArrowUp", altKey: true });
  await waitFor(() => expect(activeChat()).toBe("schnitt"));
});

it("fills the window with the video and brings conversation and timeline back", async () => {
  const user = userEvent.setup();
  await openStudio();
  const conversation = screen.getByRole("region", { name: "Gespräch" });
  expect(screen.getByRole("separator", { name: "Höhe Timeline" })).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Video maximieren" }));
  await waitFor(() => expect(conversation.hasAttribute("inert")).toBe(true));
  expect(screen.queryByRole("separator", { name: "Höhe Timeline" })).toBeNull();
  const behind = () => ["Breite Chatliste", "Breite Vorschau"].map((name) => screen.getByRole("separator", { name })).concat(document.querySelector<HTMLElement>(".studio-thread-bar") ?? []);
  expect(behind().map((element) => element.hasAttribute("inert"))).toEqual([true, true, true]);
  await user.click(screen.getByRole("button", { name: "Video verkleinern" }));
  expect(behind().map((element) => element.hasAttribute("inert"))).toEqual([false, false, false]);
  await waitFor(() => expect(conversation.hasAttribute("inert")).toBe(false));
  expect(screen.getByRole("separator", { name: "Höhe Timeline" })).toBeTruthy();
});

it("shows the versions as pictures and returns to the video when it plays", async () => {
  const user = userEvent.setup();
  await openStudio();
  const thread = { ...sampleThread("schnitt", FILM, 5), transcript: { messages: [], pendingResults: [], local: false }, queue: [], answers: [], versions: [{ id: "v1", number: 1, createdAt: NOW, end: 2, image: null }] };
  act(() => useStudioStore.setState({ threads: { schnitt: thread } }));
  await user.click(screen.getByRole("button", { name: /^Versionen/ }));
  expect(within(screen.getByRole("list", { name: "Versionen" })).getByRole("button", { name: /Version 1/ })).toBeTruthy();
  act(() => playback.set(true));
  await waitFor(() => expect(screen.queryByRole("list", { name: "Versionen" })).toBeNull());
});

it("covers the conversation with the preview only on demand in a narrow window", async () => {
  const media = vi.spyOn(window, "matchMedia").mockImplementation((query) => Object.assign(new EventTarget(), { matches: query === "(max-width: 1100px)", media: query }) as unknown as MediaQueryList);
  const user = userEvent.setup();
  await openApp("/studio");
  const conversation = await screen.findByRole("region", { name: "Gespräch" });
  expect(screen.queryByRole("region", { name: "Kompositionsvorschau" })).toBeNull();
  await user.click(screen.getByRole("button", { name: "Vorschau" }));
  expect(await screen.findByRole("region", { name: "Kompositionsvorschau" })).toBeTruthy();
  expect(conversation.hasAttribute("inert")).toBe(true);
  await user.click(screen.getByRole("button", { name: "Vorschau" }));
  await waitFor(() => expect(conversation.hasAttribute("inert")).toBe(false));
  expect(useStudioLayoutStore.getState().preview).toBe(true);
  media.mockRestore();
});

it("opens the project once per chosen chat, however fast the engine answers", async () => {
  editorState.execute.mockImplementation(async (command, params) => { if (command === "file.open") openInEngine(params.path); return true; });
  await openStudio();
  chooseChat(/^Chat logo/);
  await waitFor(() => expect(opened()).toEqual([INTRO]));
  await settle();
  expect([activeChat(), opened()]).toEqual(["logo", [INTRO]]);
  act(() => screen.getByRole("tree", { name: "Projekte und Chats" }).focus());
  chooseChat(/^Chat schnitt/);
  await settle();
  expect([activeChat(), opened()]).toEqual(["schnitt", [INTRO, FILM]]);
  expect(await screen.findByRole("region", { name: "Kompositionsvorschau" })).toBeTruthy();
});

it("opens the project of the chat beside when it takes the focus, but not while the AI works", async () => {
  editorState.execute.mockImplementation(async (command, params) => { if (command === "file.open") openInEngine(params.path); return true; });
  await openStudio();
  chooseChat(/^Chat schnitt/);
  await settle();
  const before = opened().length;
  await act(async () => { await useStudioStore.getState().openBeside("logo"); });
  expect(opened()).toHaveLength(before);
  act(() => useStudioStore.setState({ run: sampleRun("schnitt") }));
  act(() => useStudioStore.getState().focusBeside());
  await settle();
  expect(opened()).toHaveLength(before);
  act(() => { useStudioStore.setState({ run: null }); useStudioStore.getState().focusBeside(); });
  await settle();
  act(() => useStudioStore.getState().focusBeside());
  await waitFor(() => expect(opened().slice(before)).toEqual([INTRO]));
});

it("switches the project actions at the top off while they belong to another project", async () => {
  await openStudio();
  const actions = () => document.querySelector(".studio-thread-bar > .app-header-editor");
  act(() => useProjectStore.setState({ path: FILM }));
  await act(async () => { await useStudioStore.getState().openThread("schnitt"); });
  expect(actions()?.hasAttribute("inert")).toBe(false);
  await act(async () => { await useStudioStore.getState().openThread("logo"); });
  expect(actions()?.hasAttribute("inert")).toBe(true);
  act(() => useProjectStore.setState({ path: INTRO }));
  expect(actions()?.hasAttribute("inert")).toBe(false);
});

it("keeps the last choice when chats are chosen faster than their projects open", async () => {
  const waiting: (() => void)[] = [];
  editorState.execute.mockImplementation((command, params) => command === "file.open"
    ? new Promise((done) => { waiting.push(() => { openInEngine(params.path); done(true); }); }) : Promise.resolve(true));
  await openStudio();
  chooseChat(/^Chat logo/);
  await waitFor(() => expect(opened()).toEqual([INTRO]));
  chooseChat(/^Chat schnitt/);
  await waitFor(() => expect(opened()).toEqual([INTRO, FILM]));
  await act(async () => { waiting[0](); });
  await settle();
  await act(async () => { waiting[1](); });
  await settle();
  expect([activeChat(), opened()]).toEqual(["schnitt", [INTRO, FILM]]);
});

it("follows a project the user opened in the editor instead of closing it", async () => {
  const user = userEvent.setup();
  await openStudio();
  await user.click(screen.getByRole("button", { name: "Editor" }));
  await screen.findByRole("tab", { name: /Effekte/ });
  act(() => openInEngine(INTRO));
  await showStudioView(user);
  await waitFor(() => expect(activeChat()).toBe("logo"));
  await settle();
  expect(opened()).toEqual([]);
});

it("follows a project another program opened while the studio is shown", async () => {
  await openStudio();
  act(() => openInEngine(INTRO));
  await waitFor(() => expect(activeChat()).toBe("logo"));
  act(() => openInEngine("C:/Videos/Neu/Neu.ecproj"));
  await waitFor(() => expect(useStudioStore.getState()).toMatchObject({ activeThreadId: null, newThreadProject: "C:/Videos/Neu/Neu.ecproj" }));
  await settle();
  expect(opened()).toEqual([]);
});

it("leaves a project alone that was opened while an answer runs", async () => {
  await openStudio();
  act(() => useStudioStore.setState({ run: sampleRun("schnitt") }));
  act(() => openInEngine(INTRO));
  const preview = await screen.findByRole("region", { name: "Vorschau" });
  expect(within(preview).getByRole("button", { name: "Projekt öffnen" })).toHaveProperty("disabled", true);
  act(() => useStudioStore.setState({ run: null }));
  await settle();
  expect(within(preview).getByRole("button", { name: "Projekt öffnen" })).toHaveProperty("disabled", false);
  expect([activeChat(), opened()]).toEqual(["schnitt", []]);
});

it("keeps the demo open although a chat of another project is shown", async () => {
  await openStudio();
  act(() => openInEngine(null));
  expect(await screen.findByText("Dieser Chat gehört zu „Film“")).toBeTruthy();
  await settle();
  expect(opened()).toEqual([]);
});

it("opens the project of a new variant but of no other chat that appears", async () => {
  await openStudio();
  const variant = "C:/Videos/Film/Film Variante.ecproj";
  const known = useStudioStore.getState().projects;
  act(() => useStudioStore.setState({ projects: [sampleProject("Film Variante", variant, [sampleThread("variante", variant, 0)]), ...known], activeThreadId: "variante" }));
  await waitFor(() => expect(opened()).toEqual([variant]));
  act(() => useStudioStore.setState({ activeThreadId: "logo" }));
  await settle();
  expect(opened()).toEqual([variant]);
});

it.each([
  ["the studio answers", () => useStudioStore.setState({ run: sampleRun("schnitt") })],
  ["the editor chat answers", () => useAiActivityStore.setState({ owner: "chat" })],
])("shows another chat without opening its project while %s", async (_reason, begin) => {
  await openStudio();
  act(begin);
  chooseChat(/^Chat logo/);
  await waitFor(() => expect(activeChat()).toBe("logo"));
  await settle();
  expect(opened()).toEqual([]);
});

it("takes over typed input before the view changes and stays when that fails", async () => {
  const user = userEvent.setup();
  await openStudio();
  const typeEnd = async () => {
    const field = await screen.findByRole("spinbutton", { name: "Clip-Ende" });
    fireEvent.change(field, { target: { value: "2" } });
  };
  await typeEnd();
  editorState.execute.mockResolvedValue(false);
  await user.click(screen.getByRole("button", { name: "Editor" }));
  expect(await screen.findByText("Die offene Eingabe konnte nicht übernommen werden.")).toBeTruthy();
  await waitFor(() => expect(window.location.hash).toBe("#/studio"));
  expect(screen.getByRole("spinbutton", { name: "Clip-Ende" })).toHaveProperty("value", "2");
  const refused = commands().length;
  expect(refused).toBeGreaterThan(0);
  editorState.execute.mockResolvedValue(true);
  await user.click(screen.getByRole("button", { name: "Editor" }));
  await user.click(await screen.findByRole("tab", { name: "Spuren" }));
  expect(commands().length).toBeGreaterThan(refused);
  editorState.execute.mockClear();
  await typeEnd();
  await showStudioView(user);
  expect(commands().length).toBeGreaterThan(0);
});

it("never drops a running voice recording", async () => {
  const user = userEvent.setup();
  await openStudio();
  const microphone = screen.getByRole("button", { name: "Ton aufnehmen" });
  act(() => useRecordingStore.setState({ recording: true }));
  await user.click(screen.getByRole("button", { name: "Editor" }));
  expect(await screen.findByText("Beende zuerst die Tonaufnahme.")).toBeTruthy();
  await waitFor(() => expect(window.location.hash).toBe("#/studio"));
  await user.click(screen.getByRole("button", { name: "Vorschau" }));
  chooseChat(/^Chat logo/);
  await user.click(screen.getByRole("button", { name: "Neues Video" }));
  await settle();
  expect(activeChat()).toBe("schnitt");
  act(() => useStudioStore.setState({ activeThreadId: "logo" }));
  expect(screen.getByRole("button", { name: "Ton aufnehmen" })).toBe(microphone);
  expect(opened()).toEqual([]);
  act(() => useRecordingStore.setState({ recording: false }));
  await user.click(await screen.findByRole("button", { name: "Editor" }));
  expect(await screen.findByRole("tab", { name: /Effekte/ })).toBeTruthy();
});

it("keeps the recording when the window becomes narrow", async () => {
  const query = Object.assign(new EventTarget(), { matches: false });
  const media = vi.spyOn(window, "matchMedia").mockImplementation((text) => (text === "(max-width: 1100px)" ? query : Object.assign(new EventTarget(), { matches: false })) as unknown as MediaQueryList);
  await openStudio();
  const microphone = screen.getByRole("button", { name: "Ton aufnehmen" });
  act(() => useRecordingStore.setState({ recording: true }));
  act(() => { query.matches = true; query.dispatchEvent(new Event("change")); });
  expect(screen.getByRole("button", { name: "Ton aufnehmen" })).toBe(microphone);
  act(() => useRecordingStore.setState({ recording: false }));
  await waitFor(() => expect(screen.queryByRole("button", { name: "Ton aufnehmen" })).toBeNull());
  media.mockRestore();
});

const inNarrowWindow = () => {
  const query = Object.assign(new EventTarget(), { matches: false });
  const media = vi.spyOn(window, "matchMedia").mockImplementation((text) => (text === "(max-width: 1100px)" ? query : Object.assign(new EventTarget(), { matches: false })) as unknown as MediaQueryList);
  cleanups.push(() => media.mockRestore());
  return (matches: boolean) => act(() => { query.matches = matches; query.dispatchEvent(new Event("change")); });
};
const openDraft = (saved: () => Promise<boolean>) => {
  const form = document.createElement("form");
  form.dataset.editorDraft = "";
  screen.getByRole("region", { name: "Kompositionsvorschau" }).append(form);
  const asked = vi.fn(saved);
  form.addEventListener(EDITOR_DRAFT_COMMIT, (event) => { if (isEditorDraftCommit(event)) event.detail.respond(asked()); });
  return asked;
};

it("saves open input before a narrow window takes the preview away", async () => {
  const resize = inNarrowWindow();
  await openStudio();
  let finish: (saved: boolean) => void = () => {};
  const asked = openDraft(() => new Promise((resolve) => { finish = resolve; }));
  resize(true);
  await waitFor(() => expect(asked).toHaveBeenCalledOnce());
  expect(screen.getByRole("region", { name: "Kompositionsvorschau" })).toBeTruthy();
  await act(async () => finish(true));
  await waitFor(() => expect(screen.queryByRole("region", { name: "Kompositionsvorschau" })).toBeNull());
  expect(asked).toHaveBeenCalledOnce();
  expect(screen.getByRole("button", { name: "Vorschau" }).getAttribute("aria-pressed")).toBe("false");
});

it("keeps the preview in a narrow window while its input cannot be saved", async () => {
  const user = userEvent.setup();
  const resize = inNarrowWindow();
  await openStudio();
  const preview = screen.getByRole("region", { name: "Kompositionsvorschau" });
  let valid = false;
  const asked = openDraft(async () => valid);
  resize(true);
  expect(await screen.findByText("Die offene Eingabe konnte nicht übernommen werden.")).toBeTruthy();
  await settle();
  expect(asked).toHaveBeenCalledOnce();
  expect(screen.getByRole("region", { name: "Kompositionsvorschau" })).toBe(preview);
  valid = true;
  await user.click(screen.getByRole("button", { name: "Vorschau" }));
  await waitFor(() => expect(screen.queryByRole("region", { name: "Kompositionsvorschau" })).toBeNull());
  await user.click(screen.getByRole("button", { name: "Vorschau" }));
  await screen.findByRole("region", { name: "Kompositionsvorschau" });
  expect(screen.getByRole("region", { name: "Gespräch", hidden: true }).hasAttribute("inert")).toBe(true);
});

it("saves open input before a wide window moves the covering preview", async () => {
  const user = userEvent.setup();
  const resize = inNarrowWindow();
  resize(true);
  await openApp("/studio");
  await user.click(await screen.findByRole("button", { name: "Vorschau" }));
  await screen.findByRole("region", { name: "Kompositionsvorschau" });
  const asked = openDraft(async () => true);
  resize(false);
  await waitFor(() => expect(asked).toHaveBeenCalledOnce());
  await waitFor(() => expect(screen.getByRole("region", { name: "Gespräch" }).hasAttribute("inert")).toBe(false));
  expect(screen.getByRole("region", { name: "Kompositionsvorschau" })).toBeTruthy();
});

it("leaves the hidden chat list alone while the settings are shown", async () => {
  const user = userEvent.setup();
  await openStudio();
  await user.click(screen.getByRole("button", { name: "Einstellungen" }));
  await screen.findByRole("link", { name: "Zum Studio" });
  await user.keyboard("{Control>}b{/Control}");
  expect(useStudioLayoutStore.getState().sidebar).toBe(true);
});

it("keeps the shortcuts working while an approval card waits", async () => {
  const user = userEvent.setup();
  await openStudio();
  render(<StudioApprovalCard approval={approval} onAnswer={vi.fn()} />);
  fireEvent.pointerDown(screen.getByRole("region", { name: "Kompositionsvorschau" }));
  loseFocus();
  await user.keyboard("{Control>}z{/Control}");
  await waitFor(() => expect(commands()).toContain("edit.undo"));
  await user.keyboard("{Control>}{Shift>}p{/Shift}{/Control}");
  expect(await screen.findByRole("dialog", { name: "Befehlszentrale" })).toBeTruthy();
  await user.keyboard("{Escape}");
  await waitFor(() => expect(screen.queryByRole("dialog", { name: "Befehlszentrale" })).toBeNull());
  await user.keyboard("{Control>}{Shift>}b{/Shift}{/Control}");
  expect(await screen.findByRole("tab", { name: /Effekte/ })).toBeTruthy();
});

it("never replaces unsaved work without being asked", async () => {
  const user = userEvent.setup();
  const unsaved = snapshot(FILM);
  editorState.snapshot = { ...unsaved, project: { ...unsaved.project, dirty: true } };
  await openApp("/studio");
  await screen.findByRole("region", { name: "Kompositionsvorschau" });
  fireEvent.click(screen.getByRole("treeitem", { name: /^Chat logo/ }));
  const preview = await screen.findByRole("region", { name: "Vorschau" });
  expect(preview.textContent).toContain("Dieser Chat gehört zu „Intro“");
  expect(editorState.execute).not.toHaveBeenCalledWith("file.open", expect.anything());
  await user.click(within(preview).getByRole("button", { name: "Projekt öffnen" }));
  expect(editorState.execute).toHaveBeenCalledWith("file.open", { path: INTRO });
  await user.click(screen.getByRole("button", { name: "Neues Video" }));
  expect(await screen.findByText("Hier erscheint dein Video")).toBeTruthy();
});

it("brings the picture back when playback starts while the preview is hidden", async () => {
  const user = userEvent.setup();
  await openApp("/studio");
  await user.click(await screen.findByRole("button", { name: "Vorschau" }));
  await waitFor(() => expect(screen.queryByRole("region", { name: "Kompositionsvorschau" })).toBeNull());
  act(() => playback.set(true));
  expect(await screen.findByRole("region", { name: "Kompositionsvorschau" })).toBeTruthy();
});

it("lets the user return from a scene to the whole video", async () => {
  const user = userEvent.setup();
  const inScene = snapshot(FILM);
  const item = (id: number, name: string, usageCount: number, duration: number) => ({ id, name, type: "Composition", usageCount, duration });
  editorState.snapshot = { ...inScene, project: { ...inScene.project, items: [item(3, "10 Ende", 1, 2), item(1, "2 Datum", 1, 2), item(4, "Rest", 0, 1), item(2, "Sommerfest", 0, 12), { id: 9, name: "Foto", type: "Footage", usageCount: 1 }] } };
  await openStudio();
  const choice = screen.getByRole("combobox", { name: "Video oder Szene" });
  expect(choice.textContent).toBe("2 Datum");
  await user.click(choice);
  expect((await screen.findAllByRole("option")).map((option) => option.textContent)).toEqual(["Sommerfest", "Rest", "2 Datum", "10 Ende"]);
  await user.keyboard("{Home}{Enter}");
  expect(editorState.execute).toHaveBeenCalledWith("comp.open", { comp: 2 });
});

it("shows no choice for a single composition and opens the video when none is open", async () => {
  const user = userEvent.setup();
  await openStudio();
  expect(screen.queryByRole("combobox", { name: "Video oder Szene" })).toBeNull();
  const closed = snapshot(FILM);
  editorState.snapshot = { ...closed, comp: null };
  act(() => editorListeners.forEach((listener) => listener()));
  await user.click(await screen.findByRole("button", { name: "Video anzeigen" }));
  expect(editorState.execute).toHaveBeenCalledWith("comp.open", { comp: 1 });
});

it("lays an error over the studio and lets the user close it", async () => {
  const user = userEvent.setup();
  editorState.error = "Der Datenträger ist voll.";
  await openStudio();
  await user.click(screen.getByRole("button", { name: "Meldung schließen" }));
  await waitFor(() => expect(screen.queryByText("Der Datenträger ist voll.")).toBeNull());
  editorState.error = "Ein anderer Fehler.";
  act(() => openInEngine(FILM));
  expect(await screen.findByText("Ein anderer Fehler.")).toBeTruthy();
});

const loseFocus = () => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); expect(document.activeElement).toBe(document.body); };
const pressEditingKeys = (user: ReturnType<typeof userEvent.setup>) => user.keyboard("{Delete}{Backspace}{Control>}a{/Control}{Control>}c{/Control}{Control>}d{/Control}{Control>}z{/Control}");
const edits = () => commands().filter((command) => String(command).startsWith("edit."));

it("closes two errors one after the other", async () => {
  const user = userEvent.setup();
  playback.fail("Die Wiedergabe ist stehen geblieben.");
  editorState.error = "Der Datenträger ist voll.";
  await openStudio();
  await waitFor(() => expect(screen.getAllByRole("button", { name: "Meldung schließen" })).toHaveLength(2));
  await user.click(screen.getAllByRole("button", { name: "Meldung schließen" })[0]);
  await waitFor(() => expect(screen.queryByText("Die Wiedergabe ist stehen geblieben.")).toBeNull());
  await user.click(screen.getByRole("button", { name: "Meldung schließen" }));
  await waitFor(() => expect(screen.queryByText("Der Datenträger ist voll.")).toBeNull());
  await settle();
  expect(screen.queryByRole("button", { name: "Meldung schließen" })).toBeNull();
});

it.each(["/", "/studio"])("lets the shortcuts through when the edge of a clip has the focus (%s)", async (path) => {
  const user = userEvent.setup();
  await openApp(path);
  if (path === "/") await user.click(await screen.findByRole("tab", { name: "Spuren" }));
  const handle = await screen.findByRole("slider", { name: "Clip Ende" });
  act(() => handle.focus());
  await user.keyboard("{Delete}");
  await waitFor(() => expect(commands()).toContain("edit.clear"));
  await user.keyboard(" ");
  await waitFor(() => expect(playback.toggle).toHaveBeenCalled());
  editorState.execute.mockClear();
  await user.keyboard("{ArrowLeft}");
  expect(commands()).toEqual(["layer.timing"]);
});

it("lets shortcuts change the video only from the preview", async () => {
  const user = userEvent.setup();
  await openStudio();
  loseFocus();
  await pressEditingKeys(user);
  await user.click(screen.getByRole("textbox", { name: "Nachricht" }));
  loseFocus();
  await pressEditingKeys(user);
  act(() => screen.getByRole("button", { name: "Einstellungen" }).focus());
  await pressEditingKeys(user);
  act(() => screen.getByRole("region", { name: "Gespräch" }).focus());
  await pressEditingKeys(user);
  await user.keyboard("{Control>}s{/Control}");
  await waitFor(() => expect(commands()).toContain("file.save"));
  expect(edits()).toEqual([]);
  fireEvent.pointerDown(screen.getByRole("region", { name: "Kompositionsvorschau" }));
  loseFocus();
  await pressEditingKeys(user);
  await waitFor(() => expect(new Set(edits())).toEqual(new Set(["edit.undo", "edit.clear", "edit.selectAll", "edit.copy", "edit.duplicate"])));
});

it("never changes a project the studio does not show", async () => {
  const user = userEvent.setup();
  await openApp();
  await showStudioView(user);
  await waitFor(() => expect(activeChat()).toBe("schnitt"));
  fireEvent.pointerDown(await screen.findByRole("region", { name: "Kompositionsvorschau" }));
  act(() => useStudioStore.setState({ activeThreadId: "logo" }));
  const notice = await screen.findByRole("region", { name: "Vorschau" });
  loseFocus();
  await pressEditingKeys(user);
  act(() => screen.getByRole("button", { name: "KI-Studio" }).focus());
  await pressEditingKeys(user);
  act(() => screen.getByRole("separator", { name: "Breite Vorschau" }).focus());
  await pressEditingKeys(user);
  fireEvent.pointerDown(notice);
  loseFocus();
  await pressEditingKeys(user);
  act(() => within(notice).getByRole("button", { name: "Projekt öffnen" }).focus());
  await pressEditingKeys(user);
  loseFocus();
  await user.keyboard(" ");
  expect(edits()).toEqual([]);
  expect(playback.toggle).not.toHaveBeenCalled();
});

it("ignores shortcuts right after the preview was hidden", async () => {
  const user = userEvent.setup();
  await openStudio();
  fireEvent.pointerDown(screen.getByRole("region", { name: "Kompositionsvorschau" }));
  fireEvent.click(screen.getByRole("button", { name: "Vorschau" }));
  await waitFor(() => expect(screen.queryByRole("region", { name: "Kompositionsvorschau" })).toBeNull());
  loseFocus();
  await pressEditingKeys(user);
  expect(edits()).toEqual([]);
});

const loadedThread = () => ({ ...sampleThread("schnitt", FILM, 5), transcript: { messages: [], pendingResults: [], local: false }, queue: [], versions: [], answers: [] });
const openStudioNarrow = async (user: ReturnType<typeof userEvent.setup>) => {
  await openApp("/studio");
  await waitFor(() => expect(activeChat()).toBe("schnitt"));
  await user.click(await screen.findByRole("button", { name: "Vorschau" }));
  await screen.findByRole("region", { name: "Kompositionsvorschau" });
};
const waitForAnswer = () => act(() => useStudioStore.setState({ approvals: [approval], waitingThreadIds: ["schnitt"] }));

it("shows in the editor that an approval waits in the studio", async () => {
  const user = userEvent.setup();
  await openStudio();
  act(() => useStudioStore.setState({ threads: { schnitt: loadedThread() }, watching: true }));
  waitForAnswer();
  expect(screen.getByRole("button", { name: "KI-Studio" })).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Editor" }));
  expect(await screen.findByRole("button", { name: "KI-Studio, wartet auf dich" })).toBeTruthy();
  act(() => useStudioStore.setState({ watching: false }));
  await user.click(within((await screen.findByText("„Chat schnitt“ wartet auf deine Antwort.")).closest("li") ?? document.body).getByRole("button", { name: "Öffnen" }));
  await screen.findByRole("region", { name: "Gespräch" });
  await user.click(screen.getByRole("button", { name: "Editor" }));
  act(() => useStudioStore.setState({ approvals: [], waitingThreadIds: [] }));
  await waitFor(() => expect(screen.getByRole("button", { name: "KI-Studio" })).toBeTruthy());
});

const conversationIsCovered = () => screen.getByRole("region", { name: "Gespräch", hidden: true }).hasAttribute("inert");

it("makes room for a waiting approval while the video fills the window and lets the user enlarge it again", async () => {
  const user = userEvent.setup();
  await openStudio();
  await user.click(screen.getByRole("button", { name: "Video maximieren" }));
  await waitFor(() => expect(conversationIsCovered()).toBe(true));
  waitForAnswer();
  await waitFor(() => expect(conversationIsCovered()).toBe(false));
  await user.click(screen.getByRole("button", { name: "Video maximieren" }));
  await settle();
  expect(conversationIsCovered()).toBe(true);
});

it("uncovers a question in a narrow window as soon as open input is saved", async () => {
  const user = userEvent.setup();
  inNarrowWindow()(true);
  await openStudioNarrow(user);
  let saved = false;
  openDraft(async () => saved);
  act(() => useStudioStore.setState({ threads: { schnitt: loadedThread() }, waitingThreadIds: ["schnitt"] }));
  const notice = await screen.findByText("„Chat schnitt“ wartet auf deine Antwort.");
  expect(conversationIsCovered()).toBe(true);
  saved = true;
  await user.click(within(notice.closest("li") ?? document.body).getByRole("button", { name: "Öffnen" }));
  await waitFor(() => expect(conversationIsCovered()).toBe(false));
});

it("asks for the saved state after every answer, also when no version was made", async () => {
  await openStudio();
  const asked = vi.fn();
  window.addEventListener(EDITOR_SAVED_STATE, asked);
  cleanups.push(() => window.removeEventListener(EDITOR_SAVED_STATE, asked));
  act(() => useStudioStore.setState({ run: sampleRun("schnitt", { phase: "saving" }) }));
  expect(asked).not.toHaveBeenCalled();
  act(() => useStudioStore.setState({ run: null }));
  expect(asked).toHaveBeenCalledOnce();
});

it("leaves the keys of the old editor as they were", async () => {
  await openApp();
  await screen.findByRole("tab", { name: /Effekte/ });
  await userEvent.setup().keyboard("{Delete}");
  await waitFor(() => expect(commands()).toContain("edit.clear"));
});
