import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createHashHistory, RouterProvider } from "@tanstack/react-router";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { LazyEditor } from "@/editor/shell/LazyEditor";
import { LazyEditorDialogs } from "@/editor/shell/LazyEditorDialogs";
import { LazyEditorPanels } from "@/editor/shell/LazyEditorPanels";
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
import { useStudioStore } from "../lib/studio-store";
import { FILM, INTRO, sampleProject, sampleThread, showStudio } from "../test/studio-samples";
import { useStudioLayoutStore } from "./lib/studio-layout-store";
import { LazyStudioPanels } from "./LazyStudioPanels";

vi.mock("../chat/StudioConversation", async () => {
  const { MotionTextarea } = await import("@/components/interaction/MotionTextarea");
  return { StudioConversation: () => <><p>Antwort der KI</p><MotionTextarea aria-label="Nachricht" /></> };
});
const playback = vi.hoisted(() => {
  const listeners = new Set<() => void>();
  const state = { playing: false };
  return {
    toggle: vi.fn(),
    get: () => state.playing,
    set: (playing: boolean) => { state.playing = playing; listeners.forEach((listener) => listener()); },
    subscribe: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
  };
});
vi.mock("@/editor/playback/hooks/use-playback", async (original) => {
  const { usePlayback } = await original<typeof import("@/editor/playback/hooks/use-playback")>();
  const { useSyncExternalStore } = await import("react");
  return { usePlayback: (options: Parameters<typeof usePlayback>[0]) => ({ ...usePlayback(options), playing: useSyncExternalStore(playback.subscribe, playback.get), togglePlayback: playback.toggle }) };
});

const snapshot = (path: string | null): Snapshot => ({
  project: { path, dirty: false, time: 1, selectedLayers: [1], items: [{ id: 1, name: "Film", type: "Composition" }] },
  comp: { id: 1, name: "Film", width: 1920, height: 1080, duration: 5, frameRate: 25, layers: [{ id: 1, name: "Clip", type: "Footage", in: 0, out: 3, start: 0, stretch: 1 }],
    timelineTracks: [{ id: "v1", name: "Video", kind: "video", layers: [1] }] },
  viewer: [], layer: null,
});
const binding = (command: string, key: string) => ({ key: command, command, label: command, scope: "Application", keys: [key] });
const editorState = {
  snapshot: snapshot(FILM) as Snapshot | null, frame: null, busy: false, running: createLiveValue(false), error: null, previewRevision: 0, projectGeneration: 0,
  commands: ["edit.clear", "edit.copy", "edit.undo"].map((id) => ({ id, label: id, params: "{}", enabled: true, why: null })),
  bindings: [binding("edit.clear", "Delete"), binding("edit.copy", "Cmd+C"), binding("edit.undo", "Cmd+Z")],
  execute: vi.fn().mockResolvedValue(true),
};
const editorListeners = new Set<() => void>();
const watchEditor = (listener: () => void) => { editorListeners.add(listener); return () => { editorListeners.delete(listener); }; };
vi.mock("@/editor/hooks/use-editor", async () => {
  const { useSyncExternalStore } = await import("react");
  return { useEditor: () => { useSyncExternalStore(watchEditor, () => editorState.snapshot); return editorState; } };
});
let epoch = 0;
function openInEngine(path: string | null) {
  epoch += 1;
  const next = snapshot(path);
  editorState.snapshot = { ...next, project: { ...next.project, epoch } };
  editorListeners.forEach((listener) => listener());
}

beforeAll(() => Promise.all([LazyEditor.preload(), LazyEditorPanels.preload(), LazyEditorDialogs.preload(), LazyStudioPanels.preload()]));
beforeEach(() => {
  mockResizeHitAreas();
  playback.set(false);
  playback.toggle.mockClear();
  editorState.execute.mockReset().mockResolvedValue(true);
  useRecordingStore.setState({ recording: false });
  useAiActivityStore.setState({ owner: null });
  editorState.snapshot = snapshot(FILM);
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
  await user.click(await screen.findByRole("button", { name: "Abbrechen" }));
  await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  await user.keyboard("{Control>}z{/Control}");
  await waitFor(() => expect(commands()).toContain("edit.undo"));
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
  expect(JSON.parse(localStorage.getItem("l8editor:studio-layout") ?? "{}").state).toEqual({ sidebar: false, preview: true });
  await user.click(screen.getByRole("button", { name: "Chatliste" }));
  act(() => screen.getByRole("tree", { name: "Projekte und Chats" }).focus());
  await user.keyboard("{Control>}b{/Control}");
  expect(document.activeElement).toBe(screen.getByRole("region", { name: "Gespräch" }));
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
  act(() => useStudioStore.setState({ runningThreadId: "schnitt" }));
  act(() => openInEngine(INTRO));
  const preview = await screen.findByRole("region", { name: "Vorschau" });
  expect(within(preview).getByRole("button", { name: "Projekt öffnen" })).toHaveProperty("disabled", true);
  act(() => useStudioStore.setState({ runningThreadId: null }));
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
  ["the studio answers", () => useStudioStore.setState({ runningThreadId: "schnitt" })],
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
  const card = Object.assign(document.createElement("section"), { className: "studio-approval" });
  card.setAttribute("role", "alertdialog");
  document.body.append(card);
  try {
    await user.keyboard("{Control>}z{/Control}");
    await waitFor(() => expect(commands()).toContain("edit.undo"));
    await user.keyboard("{Control>}{Shift>}p{/Shift}{/Control}");
    expect(await screen.findByRole("dialog", { name: "Befehlszentrale" })).toBeTruthy();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Befehlszentrale" })).toBeNull());
    await user.keyboard("{Control>}{Shift>}b{/Shift}{/Control}");
    expect(await screen.findByRole("tab", { name: /Effekte/ })).toBeTruthy();
  } finally { card.remove(); }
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
