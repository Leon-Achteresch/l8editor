import { message as askUser, open } from "@tauri-apps/plugin-dialog";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockResizeHitAreas } from "@/editor/layout/test/mock-resize-hit-areas";
import { useAiProfileList } from "@/features/ai-chat/lib/ai-profile-list";
import type { AiProfile } from "@/features/ai-chat/types/ai-profile";
import type { ToolUseBlock } from "@/features/ai-chat/types/ai-chat";
import { MotionProvider } from "@/providers/motion-provider";
import { useAiActivityStore } from "@/stores/ai-activity-store";
import { useProjectStore } from "@/stores/project-store";
import { useRecordingStore } from "@/stores/recording-store";
import { initialStudioData } from "../lib/studio-state";
import { useStudioStore } from "../lib/studio-store";
import { useStudioStyles } from "../lib/studio-styles-store";
import { answerInvoke, createFakeStudio, showOpenProject } from "../test/fake-studio";
import type { StudioStyle } from "../types/studio-style";
import type { FakeStudio } from "../types/studio-test-backend";
import type { StudioThread } from "../types/studio-thread";
import { StudioChats } from "./StudioChats";

const mocks = vi.hoisted(() => ({ invoke: vi.fn(), events: new Map<string, (event: { payload: unknown }) => void>(), drop: null as ((event: { payload: unknown }) => void) | null, toast: vi.fn() }));
vi.mock("@tauri-apps/api/core", () => ({ invoke: mocks.invoke, isTauri: () => true, Channel: class { onmessage: (event: unknown) => void = () => undefined; } }));
vi.mock("@tauri-apps/api/event", () => ({ emit: async () => undefined, listen: async (name: string, handler: (event: { payload: unknown }) => void) => { mocks.events.set(name, handler); return () => undefined; } }));
vi.mock("@tauri-apps/api/webview", () => ({ getCurrentWebview: () => ({ onDragDropEvent: async (handler: (event: { payload: unknown }) => void) => { mocks.drop = handler; return () => undefined; } }) }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ message: vi.fn(), save: vi.fn(async () => null), open: vi.fn() }));
vi.mock("@/lib/toast", () => ({ toast: Object.assign(mocks.toast, { error: mocks.toast, info: mocks.toast, success: mocks.toast, warning: mocks.toast }) }));

const STYLES: StudioStyle[] = [
  { id: "warm", name: "Warm", description: "Ruhig", instructions: "Creme", builtin: true, image: null },
  { id: "eigen", name: "Café", description: "Eigener", instructions: "Links", builtin: false, image: null },
];
const PROJECT = "C:\\Videos\\Eins\\Eins.ecproj";

let studio: FakeStudio;
let styles: StudioStyle[];
let models: string[];
let unreachable: string | null;
let modelsReady: Promise<void>;
let keychain: string | null;
let profiles: AiProfile[];
let cli: { ready: boolean; hint: string | null; command: string | null };

const state = () => useStudioStore.getState();
const field = () => screen.findByRole<HTMLTextAreaElement>("combobox", { name: "Nachricht" });
const use = (id: string, name: string, input: unknown): ToolUseBlock => ({ type: "tool_use", id, name, input });

async function show(works = cli.ready) {
  const user = userEvent.setup();
  render(<MotionProvider><QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><StudioChats /></QueryClientProvider></MotionProvider>);
  if (works) await waitFor(() => expect(state().target).not.toBeNull());
  return user;
}

async function turn(count: number) {
  await waitFor(() => expect(studio.turns).toHaveLength(count));
  return studio.turns[count - 1];
}

async function sent(text: string) {
  const user = await show();
  await user.type(await field(), `${text}{Enter}`);
  return { user, answer: await turn(1) };
}

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("l8editor:ai-profile", "codex");
  localStorage.setItem("l8editor:ai-notices", JSON.stringify(["studio:codex"]));
  studio = createFakeStudio();
  styles = STYLES;
  models = ["default"];
  unreachable = null;
  modelsReady = Promise.resolve();
  keychain = null;
  profiles = [{ id: "codex", label: "ChatGPT (über Codex)", needsKey: false, ready: true, baseUrl: null, defaultModel: "default" }];
  cli = { ready: true, hint: null, command: null };
  mocks.invoke.mockImplementation(async (command: string, args: Record<string, unknown> = {}) => {
    if (command === "ai_profiles") { if (keychain) throw keychain; return profiles; }
    if (command === "ai_models") { await modelsReady; if (unreachable) throw unreachable; return models; }
    if (command === "ai_cli_status") return cli;
    if (command === "ai_key_status") return { set: false, last4: null };
    if (command === "license_status") return { state: "trial", daysLeft: 14 };
    if (command === "studio_styles") return styles;
    if (command === "studio_style_save") { styles = [...styles.filter((style) => style.id !== (args.style as StudioStyle).id), args.style as StudioStyle]; return args.style; }
    if (command === "studio_style_delete") { styles = styles.filter((style) => style.id !== args.id); return null; }
    return answerInvoke(studio, command, args);
  });
  vi.mocked(askUser).mockImplementation(async () => studio.dialog);
  useAiActivityStore.setState({ owner: null });
  useProjectStore.setState({ path: null, epoch: 1, userEpoch: null });
  useStudioStyles.setState({ styles: [], status: "loading", error: null });
  useStudioStore.setState({ ...initialStudioData() });
});

afterEach(async () => {
  studio.turns.forEach((entry) => entry.finish());
  await waitFor(() => expect(state().run).toBeNull());
  mocks.invoke.mockReset();
  mocks.toast.mockReset();
});

describe("writing", () => {
  it("fills the composer from a starting point", async () => {
    const user = await show();
    await user.click(await screen.findByRole("button", { name: "Sprechvideo schneiden" }));
    expect((await field()).value).toContain("Untertitel Wort für Wort");
    expect(studio.turns).toHaveLength(0);
  });

  it("puts a starting point in front of what is already written and replaces only an untouched one", async () => {
    const user = await show();
    const input = await field();
    await user.type(input, "Für mein Café in Köln");
    await user.click(screen.getByRole("button", { name: "Motion-Video aus Text" }));
    expect(input.value).toBe("Mach ein Motion-Video, 15 Sekunden, 16:9.\nThema: \nAussage am Ende: \nFür mein Café in Köln");
    await waitFor(() => expect(input.selectionStart).toBe(input.value.indexOf("Thema: ") + "Thema: ".length));
    await user.clear(input);
    await user.click(screen.getByRole("button", { name: "Motion-Video aus Text" }));
    await user.click(screen.getByRole("button", { name: "Clips im Takt der Musik" }));
    expect(input.value).toMatch(/^Bau aus meinen Clips eine Montage[^\n]*$/);
  });

  it("types a starting point like the user would, so the field can undo it", async () => {
    const typed = vi.fn(() => true);
    Object.defineProperty(document, "execCommand", { value: typed, configurable: true });
    try {
      const user = await show();
      const input = await field();
      await user.type(input, "Mein Text");
      await user.click(screen.getByRole("button", { name: "Clips im Takt der Musik" }));
      expect(typed).toHaveBeenCalledWith("insertText", false, expect.stringMatching(/^Bau aus meinen Clips .*\n$/));
      expect(state().draft.text).toBe("Mein Text");
    } finally { Reflect.deleteProperty(document, "execCommand"); }
  });

  it("sends with Enter, keeps Shift and Enter for a new line and recalls the last message with the arrow", async () => {
    const user = await show();
    await user.type(await field(), "Zeile eins{Shift>}{Enter}{/Shift}Zeile zwei{Enter}");
    const answer = await turn(1);
    expect(screen.getByText(/Zeile eins/).textContent).toBe("Zeile eins\nZeile zwei");
    expect((await field()).value).toBe("");
    act(() => answer.finish());
    expect(await screen.findByText("Fertig.")).toBeTruthy();
    await user.type(await field(), "{Alt>}{ArrowUp}{/Alt}{Control>}{ArrowUp}{/Control}{Shift>}{ArrowUp}{/Shift}");
    expect(state().draft.text).toBe("");
    await user.type(await field(), "{ArrowUp}");
    expect((await field()).value).toBe("Zeile eins\nZeile zwei");
  });

  it("keeps the draft and says what to do while no provider works", async () => {
    cli = { ready: false, hint: "Melde dich bei Codex an.", command: "codex login" };
    const user = await show();
    await user.type(await field(), "Mein Entwurf{Enter}");
    expect(await screen.findByText("codex login")).toBeTruthy();
    expect((await field()).value).toBe("Mein Entwurf");
    expect(screen.getByRole("button", { name: "Senden" })).toHaveProperty("disabled", true);
    cli = { ready: true, hint: null, command: null };
    await user.click(screen.getByRole("button", { name: "Erneut prüfen" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Senden" })).toHaveProperty("disabled", false));
    expect((await field()).value).toBe("Mein Entwurf");
  });

  it("attaches dropped and chosen files as chips and lets the user remove them", async () => {
    vi.mocked(open).mockResolvedValue(["C:\\Roh\\musik.mp3"] as never);
    const user = await show();
    act(() => mocks.drop?.({ payload: { type: "drop", paths: ["C:\\Roh\\clip.mp4"], position: { x: 1, y: 1 } } }));
    await user.click(screen.getByRole("button", { name: "Dateien anhängen" }));
    const chips = await screen.findByRole("group", { name: "Angehängt" });
    expect(within(chips).getByText("clip.mp4")).toBeTruthy();
    expect(await within(chips).findByText("musik.mp3")).toBeTruthy();
    await user.click(within(chips).getByRole("button", { name: "clip.mp4 entfernen" }));
    expect(state().draft.files).toEqual(["C:\\Roh\\musik.mp3"]);
    act(() => mocks.drop?.({ payload: { type: "drop", paths: ["C:\\Film.ecproj"], position: { x: 1, y: 1 } } }));
    expect(state().draft.files).toHaveLength(1);
  });
});

describe("words", () => {
  it("shows models by the names people know", async () => {
    models = ["sonnet", "opus", "eigenes-modell"];
    localStorage.setItem("l8editor:ai-model:codex", "sonnet");
    const user = await show();
    await user.click(await screen.findByRole("button", { name: /^KI-Modell: ChatGPT, Claude Sonnet/ }));
    await user.click(await screen.findByRole("combobox", { name: "Modell" }));
    expect((await screen.findAllByRole("option")).map((option) => option.textContent)).toEqual(["Claude Sonnet", "Claude Opus", "eigenes-modell"]);
  });

  it("explains the plan mode and both ways to work in one sentence each", async () => {
    const user = await show();
    const plan = screen.getByRole("button", { name: "Erst planen" });
    expect(plan.getAttribute("aria-description")).toMatch(/ändert noch nichts/);
    await user.hover(plan);
    expect((await screen.findByRole("tooltip")).textContent).toMatch(/ändert noch nichts/);
    await user.unhover(plan);
    const approval = screen.getByRole("combobox", { name: "Freigabe" });
    await user.hover(approval);
    await waitFor(() => expect(screen.getByRole("tooltip").textContent).toMatch(/fragt dich, bevor/));
    await user.click(approval);
    await user.hover(await screen.findByRole("option", { name: /Selbstständig/ }));
    await waitFor(() => expect(screen.queryByRole("tooltip")).toBeNull());
    await user.click(await screen.findByRole("option", { name: /Selbstständig.*ohne zu fragen/ }));
    expect(state().settings.approval).toBe("auto");
  });
});

describe("getting unstuck", () => {
  it("sends nothing to the old provider while the models of the new one still load", async () => {
    profiles = [...profiles, { id: "ollama", label: "Ollama", needsKey: false, ready: true, baseUrl: "http://localhost:11434/v1", defaultModel: null }];
    const user = await show();
    await user.click(screen.getByRole("button", { name: /^KI-Modell/ }));
    let loaded = () => undefined as void;
    modelsReady = new Promise<void>((resolve) => { loaded = resolve; });
    models = ["qwen3:8b"];
    await user.click(await screen.findByRole("combobox", { name: "Anbieter" }));
    await user.click(await screen.findByRole("option", { name: "Ollama" }));
    expect(state().target).toBeNull();
    await user.keyboard("{Escape}");
    await user.type(await field(), "Privat{Enter}");
    expect(screen.getByRole("button", { name: "Senden" })).toHaveProperty("disabled", true);
    expect(studio.turns).toHaveLength(0);
    expect((await field()).value).toBe("Privat");
    act(() => loaded());
    await waitFor(() => expect(state().target?.profile).toBe("ollama"));
    await user.type(await field(), "{Enter}");
    expect(await turn(1)).toMatchObject({ profile: "ollama", studio: { address: "http://localhost:11434/v1" } });
  });

  it("forgets the old address at once when it changes in the chat of the editor", async () => {
    localStorage.setItem("l8editor:ai-profile", "custom");
    profiles = [{ id: "custom", label: "Eigener Endpunkt", needsKey: false, ready: true, baseUrl: "http://localhost:9/v1", defaultModel: "m" }];
    await show();
    expect(state().target).toMatchObject({ local: true, address: "http://localhost:9/v1" });
    modelsReady = new Promise(() => undefined);
    act(() => useAiProfileList.setState({ profiles: [{ ...profiles[0], baseUrl: "https://ki.example.com/v1" }] }));
    expect(state().target).toBeNull();
  });

  it("can repeat a failed request to go on", async () => {
    const { user, answer } = await sent("Eins");
    act(() => answer.fail("Die Antwort des Anbieters wurde unterbrochen."));
    keychain = "Gesperrt";
    await user.click(await screen.findByRole("button", { name: "Erneut versuchen" }));
    expect(await screen.findByText(/Der Anbieter ließ sich nicht prüfen/)).toBeTruthy();
    keychain = null;
    const again = screen.getByRole("button", { name: "Erneut versuchen" });
    expect(again.getAttribute("aria-disabled")).toBeNull();
    await user.click(again);
    await turn(2);
  });

  it("offers to look for a missing project file again", async () => {
    const { user, answer } = await sent("Eins");
    act(() => answer.finish());
    await waitFor(() => expect(state().run).toBeNull());
    const project = studio.path ?? "";
    studio.path = "C:\\Anderes.ecproj";
    studio.missing.add(project);
    await user.type(await field(), "Weiter{Enter}");
    await screen.findByText(/ist nicht mehr da/);
    studio.missing.clear();
    await user.click(screen.getByRole("button", { name: "Erneut versuchen" }));
    expect((await turn(2)).project).toBe(project);
  });

  it("lets the user change a wrong address right at the error and in the model menu", async () => {
    localStorage.setItem("l8editor:ai-profile", "custom");
    profiles = [{ id: "custom", label: "Eigener Endpunkt", needsKey: false, ready: true, baseUrl: "http://localhost:9/v1", defaultModel: null }];
    unreachable = "Eigener Endpunkt ist nicht erreichbar. Läuft der Server?";
    const user = await show(false);
    expect(await screen.findByText(unreachable)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Adresse ändern" }));
    expect(screen.getByLabelText<HTMLInputElement>("Adresse").value).toBe("http://localhost:9/v1");
    await user.click(screen.getByRole("button", { name: "Abbrechen" }));
    await user.click(screen.getByRole("button", { name: /^KI-Modell/ }));
    await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Adresse ändern" }));
    expect(await screen.findByLabelText("Adresse")).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("shows the address form when the address is removed in the chat of the editor", async () => {
    localStorage.setItem("l8editor:ai-profile", "custom");
    profiles = [{ id: "custom", label: "Eigener Endpunkt", needsKey: false, ready: true, baseUrl: "http://localhost:9/v1", defaultModel: "m" }];
    await show();
    act(() => useAiProfileList.setState({ profiles: [{ ...profiles[0], ready: false, baseUrl: null }] }));
    expect(await screen.findByLabelText("Adresse")).toBeTruthy();
  });

  it("talks about videos, not about issues, when it asks for an Anthropic key", async () => {
    localStorage.setItem("l8editor:ai-profile", "anthropic");
    profiles = [{ id: "anthropic", label: "Anthropic (API-Key)", needsKey: true, ready: false, baseUrl: null, defaultModel: "claude-sonnet-5-5" }];
    await show(false);
    expect(await screen.findByLabelText("Anthropic-API-Key")).toBeTruthy();
    expect(screen.getByText(/baut Claude dein Video/)).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/GitHub/);
  });

  it("asks once before a talk from this device goes to an online provider", async () => {
    const { user, answer } = await sent("Eins");
    act(() => answer.finish());
    await waitFor(() => expect(state().run).toBeNull());
    const id = state().activeThreadId ?? "";
    act(() => useStudioStore.setState(({ threads }) => ({ threads: { ...threads, [id]: { ...threads[id], transcript: { ...threads[id].transcript, local: true }, answers: threads[id].answers.map((known) => ({ ...known, recipient: null })) } } })));
    expect(screen.getByText(/^Dieses Gespräch blieb bisher auf deinem Gerät\. Soll jetzt alles an OpenAI \(ChatGPT\) gehen\?$/)).toBeTruthy();
    await user.type(await field(), "Zwei{Enter}");
    expect(studio.turns).toHaveLength(1);
    await user.click(screen.getByRole("button", { name: "Ja, hier weiter" }));
    expect(screen.queryByText(/blieb bisher auf deinem Gerät/)).toBeNull();
    await user.type(await field(), "{Enter}");
    await turn(2);
  });

  it("offers a way out for broken files and for a project file that is gone", async () => {
    studio.broken.set("C:\\Roh\\weg.mp4", "missing");
    const user = await show();
    act(() => state().changeDraft({ files: ["C:\\Roh\\weg.mp4"] }));
    await user.type(await field(), "Los{Enter}");
    expect(await screen.findByText("„weg.mp4“ ist nicht mehr da.")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Ohne diese Dateien senden" }));
    const first = await turn(1);
    act(() => first.finish());
    await waitFor(() => expect(state().run).toBeNull());
    const project = studio.path ?? "";
    studio.path = "C:\\Anderes.ecproj";
    studio.missing.add(project);
    await user.type(await field(), "Weiter{Enter}");
    expect(await screen.findByText(/ist nicht mehr da\. Vielleicht wurde sie umbenannt/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Letzte Version nehmen" })).toBeTruthy();
    vi.mocked(open).mockResolvedValue("C:\\Videos\\Umbenannt.ecproj" as never);
    await user.click(screen.getByRole("button", { name: "Datei wählen" }));
    expect((await turn(2)).project).toBe("C:\\Videos\\Umbenannt.ecproj");
  });

  it("keeps an error in scene code quiet while the AI repairs it, with the details behind the fold", async () => {
    const { user, answer } = await sent("Eins");
    const fault = "Fehler im Szenencode, Zeile 2: title is not defined\n2 | title.show()\nBerichtige die Stelle mit edits.";
    act(() => {
      answer.emit({ type: "message", message: { role: "assistant", content: [use("a", "code_scene", { action: "preview", scene: "Auftakt" })] } });
      answer.emit({ type: "result", result: { type: "tool_result", tool_use_id: "a", content: fault, is_error: true } });
    });
    const line = await screen.findByRole("button", { name: /Fehler im Code, wird berichtigt/ });
    expect(screen.queryByText(/title is not defined/)).toBeNull();
    expect(screen.queryByLabelText("Nicht geklappt")).toBeNull();
    await user.click(line);
    expect(await screen.findByText(/title is not defined/)).toBeTruthy();
    act(() => {
      answer.emit({ type: "message", message: { role: "assistant", content: [use("b", "code_scene", { action: "render", scene: "Auftakt" })] } });
      answer.emit({ type: "result", result: { type: "tool_result", tool_use_id: "b", content: "Auf dem Datenträger des Projekts ist zu wenig Platz.", is_error: true } });
    });
    expect(await screen.findByText(/zu wenig Platz/)).toBeTruthy();
  });

  it("calls a stop a stop, also for screen readers and in the steps", async () => {
    const { user, answer } = await sent("Eins");
    act(() => answer.emit({ type: "message", message: { role: "assistant", content: [use("a", "look", {})] } }));
    studio.holding.set("ai_cancel", new Promise(() => undefined));
    await user.type(await field(), "{Escape}");
    act(() => answer.finish({ error: "Anfrage abgebrochen.", messages: [{ role: "assistant", content: [use("a", "look", {})] }, { role: "user", content: [{ type: "tool_result", tool_use_id: "a", content: "Vom Nutzer abgebrochen.", is_error: true }] }] }));
    await waitFor(() => expect(state().run).toBeNull());
    expect(screen.getByText("Die Antwort ist gestoppt.")).toBeTruthy();
    expect(screen.queryByText(/Antwort ist fertig|nicht geklappt/)).toBeNull();
    await user.click(screen.getByRole("button", { name: /1 Schritt/ }));
    expect(await screen.findByLabelText("Abgebrochen")).toBeTruthy();
  });
});

describe("focus", () => {
  const attach = () => act(() => state().changeDraft({
    files: ["C:\\Roh\\clip.mp4"], images: [{ type: "image", media_type: "image/png", data: "" }], media: [{ item: 4, name: "theke.mp4", kind: "video", seconds: 9, width: 1920, height: 1080, audio: true }],
    notes: [{ id: "n", comp: 1, from: 1, to: null, x: null, y: null, text: "Größer" }],
    layers: [{ comp: 1, layer: 2, name: "Titel" }], styles: [{ id: "warm", name: "Warm", instructions: "Creme" }],
  }));

  it("returns to the message after any chip is removed", async () => {
    const user = await show();
    attach();
    for (const name of [/^clip.mp4 e/, /^Bild 1 e/, /^theke.mp4 e/, /^1 · .* entfernen/, /^Titel e/, /^Warm e/]) {
      await user.click(screen.getByRole("button", { name }));
      expect(document.activeElement, String(name)).toBe(await field());
    }
    expect(screen.queryByRole("group", { name: "Angehängt" })).toBeNull();
  });

  it("does the same where a click does not focus a button", async () => {
    await show();
    attach();
    act(() => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); });
    fireEvent.click(screen.getByRole("button", { name: "clip.mp4 entfernen" }));
    await waitFor(async () => expect(document.activeElement).toBe(await field()));
  });

  it("returns to the message when a clicked button disappears or is switched off", async () => {
    const { user } = await sent("Eins");
    await user.type(await field(), "Zwei{Enter}");
    await user.click(screen.getByRole("button", { name: "Stoppen" }));
    expect(document.activeElement).toBe(await field());
    await user.click(await screen.findByRole("button", { name: "Fortsetzen" }));
    expect(document.activeElement).toBe(await field());
    await turn(2);
  });

  it("leaves the focus alone when the user is somewhere else", async () => {
    const user = await show();
    attach();
    screen.getByRole("button", { name: "Warm entfernen" }).focus();
    await user.click(document.body);
    act(() => state().changeDraft({ styles: [] }));
    expect(document.activeElement).toBe(document.body);
  });

  it("stays inside the style dialog when a row disappears", async () => {
    const user = await show();
    await user.click(screen.getByRole("button", { name: "Stile" }));
    const dialog = await screen.findByRole("dialog", { name: "Stile" });
    await user.click(await within(dialog).findByRole("button", { name: "Café löschen" }));
    await waitFor(() => expect(within(dialog).queryByRole("button", { name: "Café löschen" })).toBeNull());
    expect(dialog.contains(document.activeElement)).toBe(true);
  });
});

describe("menus", () => {
  it("mentions media and layers of the open project with the keyboard", async () => {
    studio.path = PROJECT;
    studio.items = [{ id: 1, name: "Haupt", type: "Composition" }, { id: 4, name: "theke.mp4", type: "Video", duration: 9, size: [1920, 1080] }, { id: 5, name: "musik.mp3", type: "Audio", duration: 90 }];
    useProjectStore.setState({ path: PROJECT, epoch: 1 });
    useStudioStore.setState({ newThreadProject: PROJECT });
    const user = await show();
    await user.type(await field(), "Kürze @");
    const menu = await screen.findByRole("listbox", { name: "Vorschläge" });
    expect((await within(menu).findAllByRole("option")).map((option) => option.textContent)).toEqual(["theke.mp4", "musik.mp3"]);
    await user.keyboard("{ArrowDown}{Enter}");
    expect(state().draft.media.map((media) => media.item)).toEqual([5]);
    expect(state().draft.text).toBe("Kürze ");
    expect(studio.turns).toHaveLength(0);
  });

  it("offers no media of a project the new chat does not belong to", async () => {
    studio.path = PROJECT;
    studio.items = [{ id: 4, name: "theke.mp4", type: "Video" }];
    useProjectStore.setState({ path: PROJECT, epoch: 1 });
    const user = await show();
    await user.type(await field(), "@");
    expect(await screen.findByText("Keine Medien oder Ebenen gefunden")).toBeTruthy();
  });

  it("applies a style with #, closes with Escape and runs actions with a slash", async () => {
    const user = await show();
    await user.type(await field(), "#caf");
    await user.click(await screen.findByRole("option", { name: /Café/ }));
    expect(state().draft.styles).toEqual([{ id: "eigen", name: "Café", instructions: "Links" }]);
    await user.type(await field(), "/");
    expect(await screen.findByRole("option", { name: /Erst planen/ })).toBeTruthy();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("listbox")).toBeNull();
    await user.clear(await field());
    await user.type(await field(), "/plan{Enter}");
    expect(state().draft.plan).toBe(true);
    expect(state().draft.text).toBe("");
  });

  it("adds the request of an action to what is already written", async () => {
    const user = await show();
    const input = await field();
    await user.type(input, "Mach den Titel größer");
    input.setSelectionRange(0, 0);
    await user.keyboard("/exp{Enter}");
    expect(state().draft.text).toBe("Mach den Titel größer\nExportiere das Video.");
    await user.clear(input);
    await user.type(input, "/stil{Enter}");
    expect(state().draft.text).toBe("Speichere den Look dieses Videos als Stil.");
  });

  it("manages own styles and leaves the included ones alone", async () => {
    const user = await show();
    await user.click(screen.getByRole("button", { name: "Stile" }));
    const dialog = await screen.findByRole("dialog", { name: "Stile" });
    expect(within(dialog).queryByRole("button", { name: "Warm löschen" })).toBeNull();
    await user.click(within(dialog).getByRole("button", { name: /^Warm/ }));
    expect(state().draft.styles[0]?.id).toBe("warm");
    await user.click(within(dialog).getByRole("button", { name: "Neuer Stil" }));
    await user.type(screen.getByLabelText("Name"), "Neon");
    await user.type(screen.getByLabelText("Regeln für die KI"), "Laut");
    await user.click(screen.getByRole("button", { name: "Speichern" }));
    expect(await within(dialog).findByText("Neon")).toBeTruthy();
    await user.click(within(dialog).getByRole("button", { name: "Café löschen" }));
    await waitFor(() => expect(within(dialog).queryByText("Café")).toBeNull());
    await user.click(await within(dialog).findByRole("button", { name: "Rückgängig" }));
    expect(await within(dialog).findByText("Café")).toBeTruthy();
    expect(styles.find((style) => style.id === "eigen")).toEqual(STYLES[1]);
    expect(within(dialog).queryByRole("button", { name: "Rückgängig" })).toBeNull();
  });

  it("keeps an unfinished style when the dialog is closed", async () => {
    const user = await show();
    await user.click(screen.getByRole("button", { name: "Stile" }));
    await user.click(await screen.findByRole("button", { name: "Neuer Stil" }));
    await user.type(screen.getByLabelText("Name"), "Neon");
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await user.click(screen.getByRole("button", { name: "Stile" }));
    expect((await screen.findByLabelText<HTMLInputElement>("Name")).value).toBe("Neon");
    await user.click(screen.getByRole("button", { name: "Abbrechen" }));
    await user.click(await screen.findByRole("button", { name: "Neuer Stil" }));
    expect(screen.getByLabelText<HTMLInputElement>("Name").value).toBe("");
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await user.click(screen.getByRole("button", { name: "Stile" }));
    expect(await screen.findByRole("button", { name: "Neuer Stil" })).toBeTruthy();
  });

  it("finds a style that was saved somewhere else as soon as the menu opens", async () => {
    const user = await show();
    await waitFor(() => expect(useStudioStyles.getState().status).toBe("ready"));
    styles = [...STYLES, { ...STYLES[1], id: "neu", name: "Herbstlook" }];
    await user.type(await field(), "#herbst");
    expect(await screen.findByRole("option", { name: /Herbstlook/ })).toBeTruthy();
  });

  it("knows a style right after the AI saved it", async () => {
    const { answer } = await sent("Speichere den Look");
    styles = [...STYLES, { ...STYLES[1], id: "neu", name: "Herbstlook" }];
    act(() => answer.finish({ messages: [
      { role: "assistant", content: [use("s", "save_style", { name: "Herbstlook" })] },
      { role: "user", content: [{ type: "tool_result", tool_use_id: "s", content: "{\"id\":\"neu\",\"name\":\"Herbstlook\"}" }] },
      { role: "assistant", content: [{ type: "text", text: "Gespeichert." }] },
    ] }));
    await waitFor(() => expect(useStudioStyles.getState().styles.map((style) => style.name)).toContain("Herbstlook"));
  });
});

describe("answers", () => {
  it("streams text without a live region, then folds the work into one line", async () => {
    const { user, answer } = await sent("Los");
    act(() => {
      answer.emit({ type: "message", message: { role: "assistant", content: [{ type: "text", text: "Ich schaue." }, use("a", "look", {})] } });
      answer.emit({ type: "result", result: { type: "tool_result", tool_use_id: "a", content: "{}", image: "QUJD" } });
      answer.emit({ type: "text", text: "Fast fer" });
    });
    const text = await screen.findByText("Fast fer");
    expect(text.closest("[aria-live], [role=log], [role=status], [role=alert]")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Bilder ansehen groß zeigen" }));
    expect(await screen.findByRole("dialog", { name: "Bilder ansehen" })).toBeTruthy();
    await user.keyboard("{Escape}");
    act(() => answer.finish({ messages: [
      { role: "assistant", content: [{ type: "text", text: "Ich schaue." }, use("a", "look", {})] }, { role: "user", content: [{ type: "tool_result", tool_use_id: "a", content: "{}" }] },
      { role: "assistant", content: [{ type: "text", text: "Alles fertig." }] },
    ] }));
    const log = await screen.findByRole("button", { name: /1 Schritt/ });
    expect(log.getAttribute("aria-expanded")).toBe("false");
    expect(screen.getByText("Alles fertig.")).toBeTruthy();
    expect(screen.getByText(/Fertig um/)).toBeTruthy();
    await user.click(log);
    expect(screen.getByText("Ich schaue.")).toBeTruthy();
  });

  it("queues while busy: reorder by keyboard, edit, delete, send now", async () => {
    const { user, answer } = await sent("Eins");
    for (const text of ["Zwei", "Drei", "Vier"]) await user.type(await field(), `${text}{Enter}`);
    const queue = screen.getByRole("region", { name: "Warteschlange" });
    const order = () => within(queue).getAllByRole("listitem").map((row) => row.querySelector(".studio-queue-text")?.textContent);
    expect(order()).toEqual(["Zwei", "Drei", "Vier"]);
    within(queue).getByRole("button", { name: "Verschieben, 3 von 3" }).focus();
    await user.keyboard("{ArrowUp}{ArrowUp}{ArrowUp}");
    expect(order()).toEqual(["Vier", "Zwei", "Drei"]);
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Verschieben, 1 von 3");
    await user.click(within(queue).getAllByRole("button", { name: "Bearbeiten" })[1]);
    expect((await field()).value).toBe("Zwei");
    expect(document.activeElement).toBe(await field());
    await user.click(within(queue).getAllByRole("button", { name: "Löschen" })[0]);
    expect(order()).toEqual(["Drei"]);
    await user.click(within(queue).getByRole("button", { name: "Jetzt senden" }));
    expect((await turn(2)).messages.at(-1)?.content.at(-1)).toEqual({ type: "text", text: "Drei" });
    expect(screen.getByText("Gestoppt")).toBeTruthy();
    expect(answer.id).not.toBe(studio.turns[1]?.id);
  });

  it("says why a message waits during a recording", async () => {
    const user = await show();
    act(() => useRecordingStore.setState({ recording: true }));
    await user.type(await field(), "Los{Enter}");
    expect(await screen.findByText("Wartet, bis die Tonaufnahme fertig ist")).toBeTruthy();
    expect(studio.turns).toHaveLength(0);
    act(() => useRecordingStore.setState({ recording: false }));
    await turn(1);
    expect(screen.queryByRole("region", { name: "Warteschlange" })).toBeNull();
  });

  it("says whether a message waits for another chat or for memory", async () => {
    const { user, answer } = await sent("Eins");
    act(() => state().newThread());
    await user.type(await field(), "Zwei{Enter}");
    expect(await screen.findByText("Wartet auf einen anderen Chat")).toBeTruthy();
    act(() => useStudioStore.setState({ shortOfMemory: true }));
    expect(screen.getByText("Wartet auf freien Arbeitsspeicher")).toBeTruthy();
    act(() => answer.finish());
    const second = await turn(2);
    act(() => second.finish());
  });

  it("shows a queued answer as given, and opens the question again when it is removed", async () => {
    const { user, answer } = await sent("Los");
    act(() => answer.finish({ messages: [{ role: "assistant", content: [use("q", "ask_user", { questions: [{ question: "Welches Format?", options: ["Hoch", "Quer"] }] })] }] }));
    await screen.findByRole("button", { name: "Hoch" });
    const asking = state().activeThreadId ?? "";
    act(() => { state().newThread(); state().changeDraft({ text: "Anderes Video" }); state().send(); });
    await turn(2);
    await act(async () => { await state().openThread(asking); });
    await user.click(screen.getByRole("button", { name: "Hoch" }));
    expect(screen.queryByRole("button", { name: "Quer" })).toBeNull();
    expect(screen.getByText("Welches Format?").parentElement?.textContent).toContain("Hoch");
    await user.click(within(screen.getByRole("region", { name: "Warteschlange" })).getByRole("button", { name: "Löschen" }));
    expect(screen.getByRole("button", { name: "Quer" })).toBeTruthy();
  });

  it("stops with Escape and holds the queue until the user goes on", async () => {
    const { user } = await sent("Eins");
    await user.type(await field(), "Zwei{Enter}{Escape}");
    expect(await screen.findByText("Warteschlange angehalten")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Fortsetzen" }));
    await turn(2);
  });

  it("asks back on a card and hands the clicked answer over", async () => {
    const { user, answer } = await sent("Los");
    act(() => answer.finish({ messages: [{ role: "assistant", content: [use("q", "ask_user", { questions: [{ question: "Welches Format?", options: ["Hoch", "Quer"] }] })] }] }));
    await user.click(await screen.findByRole("button", { name: "Hoch" }));
    expect((await turn(2)).messages.at(-1)?.content).toEqual([{ type: "tool_result", tool_use_id: "q", content: "Welches Format?: Hoch" }]);
    expect(await screen.findByText("Hoch")).toBeTruthy();
    expect(document.activeElement).toBe(await field());
  });

  it("never approves with a key meant for something else", async () => {
    const { user, answer } = await sent("Los");
    const ask = (id: string) => act(() => mocks.events.get("ai:confirm")?.({ payload: { id, tool: "run_script", args: { code: "1" }, expires_in_ms: 60_000 } }));
    const answers = () => studio.calls.filter(([name]) => name === "ai_confirm").map(([, args]) => args);
    const input = await field();
    expect(document.activeElement).toBe(input);
    ask("c1");
    const card = await screen.findByRole("group", { name: "Schritt erlauben?" });
    expect(document.activeElement).toBe(input);
    expect(screen.getAllByRole("status").some((region) => region.textContent?.includes("Freigabe: Skript ausführen"))).toBe(true);
    await user.type(input, "Weiter{Enter}");
    fireEvent.keyDown(card, { key: "Enter" });
    expect(answers()).toEqual([]);
    const allow = within(card).getByRole("button", { name: "Erlauben" });
    await user.click(allow);
    expect(answers()).toEqual([]);
    await waitFor(() => expect(allow.getAttribute("aria-disabled")).toBeNull(), { timeout: 2_000 });
    await user.click(allow);
    expect(answers()).toEqual([{ id: "c1", approve: true }]);
    act(() => input.blur());
    ask("c2");
    const decline = await screen.findByRole("button", { name: "Ablehnen" });
    expect(document.activeElement).toBe(decline);
    await user.keyboard("{Escape}");
    expect(answers().at(-1)).toEqual({ id: "c2", approve: false });
    expect(state().run?.stopping).toBe(false);
    expect(document.activeElement).toBe(input);
    act(() => answer.finish());
    await turn(2);
  });

  it("offers the right way out of each error", async () => {
    const { user, answer } = await sent("Los");
    act(() => answer.finish({ messages: [], error: "Das Gespräch ist zu lang für dieses Modell." }));
    await user.click(await screen.findByRole("button", { name: "Neuer Chat" }));
    expect(state().activeThreadId).toBeNull();
    await user.type(await field(), "Neu{Enter}");
    const second = await turn(2);
    act(() => second.finish({ messages: [], error: "You've hit your usage limit." }));
    expect((await screen.findByRole("alert")).textContent).toContain("anderen Anbieter");
    await user.click(screen.getByRole("button", { name: "Erneut versuchen" }));
    act(() => studio.turns[2]?.finish());
    await turn(3);
  });

  it("restores a version without losing the focus and marks it as current", async () => {
    const { user, answer } = await sent("Eins");
    act(() => answer.finish());
    await waitFor(() => expect(state().run).toBeNull());
    await user.type(await field(), "Zwei{Enter}");
    const second = await turn(2);
    act(() => second.finish());
    await waitFor(() => expect(state().run).toBeNull());
    act(() => showOpenProject(studio));
    const first = screen.getByRole("region", { name: "Version 1" });
    const restore = within(first).getByRole("button", { name: "Zurückholen" });
    await user.click(restore);
    expect(await within(first).findByText("Aktueller Stand")).toBeTruthy();
    expect(document.activeElement).toBe(restore);
    expect(screen.getByText("Version 1 zurückgeholt")).toBeTruthy();
  });

  it("offers the way back once the user changed the video by hand, also after the project was opened again", async () => {
    const { user, answer } = await sent("Eins");
    act(() => answer.finish());
    await waitFor(() => expect(state().run).toBeNull());
    const card = screen.getByRole("region", { name: "Version 1" });
    const path = state().threads[state().activeThreadId ?? ""]?.project ?? null;
    const edit = (current: string | null) => act(() => { studio.current = current; useProjectStore.getState().setProject(path, studio.epoch); });
    edit("v1");
    expect(await within(card).findByRole("button", { name: "Aktueller Stand" })).toBeTruthy();
    edit(null);
    expect(await within(card).findByText("Seitdem von Hand geändert")).toBeTruthy();
    expect(within(card).queryByText("Aktueller Stand")).toBeNull();
    act(() => useProjectStore.getState().setProject(null, 7));
    expect(within(card).queryByText("Aktueller Stand")).toBeNull();
    edit(null);
    expect(await within(card).findByText("Seitdem von Hand geändert")).toBeTruthy();
    act(() => useStudioStore.setState(({ projects }) => ({ projects: projects.map((known) => ({ ...known, threads: [...known.threads, { ...known.threads[0], id: "anderer", updatedAt: Date.now() }] })) })));
    expect(within(card).getByText("Seitdem geändert")).toBeTruthy();
    edit("v1");
    expect(await within(card).findByRole("button", { name: "Aktueller Stand" })).toBeTruthy();
    expect(within(card).queryByText(/^Seitdem/)).toBeNull();
    edit(null);
    await user.click(await within(card).findByRole("button", { name: "Zurückholen" }));
    expect(await screen.findByText("Version 1 zurückgeholt")).toBeTruthy();
    expect(await within(card).findByRole("button", { name: "Aktueller Stand" })).toBeTruthy();
  });

  it("never claims a state it could not check", async () => {
    studio.failing.set("studio_version_current", "Nicht lesbar");
    const { answer } = await sent("Eins");
    act(() => answer.finish());
    const card = await screen.findByRole("region", { name: "Version 1" });
    act(() => useProjectStore.getState().setProject(state().threads[state().activeThreadId ?? ""]?.project ?? null, studio.epoch));
    expect(await within(card).findByRole("button", { name: "Zurückholen" })).toBeTruthy();
    expect(within(card).queryByText("Seitdem von Hand geändert")).toBeNull();
  });

  it("hides the open tasks once a plan is delivered and keeps them after a stop or an error", async () => {
    const planned = [
      { role: "assistant" as const, content: [use("t", "tasks", { tasks: [{ title: "Idee", state: "done" }, { title: "Bauen", state: "open" }] })] },
      { role: "user" as const, content: [{ type: "tool_result" as const, tool_use_id: "t", content: "{}" }] },
    ];
    const { user, answer } = await sent("Mach einen Plan");
    act(() => planned.forEach((message) => answer.emit(message.role === "assistant" ? { type: "message", message } : { type: "result", result: message.content[0] })));
    expect(await screen.findByText("1 von 2")).toBeTruthy();
    act(() => { studio.path = null; answer.finish({ messages: [...planned, { role: "assistant", content: [{ type: "text", text: "Das ist der Plan." }] }] }); });
    await waitFor(() => expect(state().run).toBeNull());
    expect(screen.queryByText("1 von 2")).toBeNull();
    await user.type(await field(), "Bau es{Enter}");
    const second = await turn(2);
    act(() => second.finish({ messages: planned, error: "Der Anbieter antwortet nicht." }));
    await waitFor(() => expect(state().run).toBeNull());
    expect(screen.queryByText("1 von 2")).toBeTruthy();
  });

  it("keeps the draft and the focus when the user switches chats", async () => {
    const { answer } = await sent("Eins");
    act(() => answer.finish());
    await waitFor(() => expect(state().run).toBeNull());
    const thread = state().activeThreadId ?? "";
    const input = await field();
    input.focus();
    act(() => { state().changeDraft({ text: "Hier geht es weiter" }); state().newThread(); });
    expect(input.value).toBe("");
    await act(async () => { await state().openThread(thread); });
    expect(input.value).toBe("Hier geht es weiter");
    expect(document.activeElement).toBe(input);
  });
});

describe("two chats side by side", () => {
  const meta = (id: string, title: string): StudioThread => ({
    id, title, project: `C:\\Videos\\${id}.ecproj`, createdAt: 1, updatedAt: 1, archived: false, unread: false, pinned: false, order: null, parent: null,
    transcript: { messages: [{ role: "user", content: [{ type: "text", text: `Bitte ${title}` }] }, { role: "assistant", content: [{ type: "text", text: `Antwort ${title}` }] }], pendingResults: [], local: false }, queue: [], versions: [], answers: [],
  });

  async function showBoth() {
    mockResizeHitAreas();
    for (const thread of [meta("eins", "Eins"), meta("zwei", "Zwei")]) studio.threads.set(thread.id, thread);
    const user = await show();
    await act(async () => { await state().loadProjects(); await state().openThread("eins"); await state().openBeside("zwei"); });
    return { user, left: screen.getByRole("region", { name: "Chat Eins" }), right: screen.getByRole("region", { name: "Chat Zwei" }) };
  }

  it("shows both talks, writes into the one that is touched and keeps the drafts apart", async () => {
    const { user, left, right } = await showBoth();
    expect(within(left).getByText("Antwort Eins")).toBeTruthy();
    expect(within(right).getByText("Antwort Zwei")).toBeTruthy();
    await user.type(within(left).getByRole("combobox", { name: "Nachricht" }), "Entwurf links");
    const other = within(right).getByRole<HTMLTextAreaElement>("combobox", { name: "Nachricht" });
    await user.click(other);
    expect(state().activeThreadId).toBe("zwei");
    expect(document.activeElement).toBe(other);
    await user.type(other, "Nach rechts{Enter}");
    expect((await turn(1)).studio.thread).toBe("zwei");
    expect(within(left).getByRole<HTMLTextAreaElement>("combobox", { name: "Nachricht" }).value).toBe("Entwurf links");
    expect(within(left).queryByRole("button", { name: "Stoppen" })).toBeNull();
    expect(within(right).getByRole("button", { name: "Stoppen" })).toBeTruthy();
  });

  it("locks the other half during a recording, so nothing lands in the wrong chat", async () => {
    const { user, left, right } = await showBoth();
    act(() => useRecordingStore.setState({ recording: true }));
    expect(right.hasAttribute("inert")).toBe(true);
    expect(left.hasAttribute("inert")).toBe(false);
    await user.click(screen.getByRole("button", { name: "Eins schließen" }));
    expect(state()).toMatchObject({ activeThreadId: "eins", beside: { thread: "zwei" } });
    act(() => useRecordingStore.setState({ recording: false }));
    expect(right.hasAttribute("inert")).toBe(false);
  });

  it("closes the pane whose cross is pressed and keeps the other one", async () => {
    const { user } = await showBoth();
    await user.click(screen.getByRole("button", { name: "Eins schließen" }));
    expect(state()).toMatchObject({ activeThreadId: "zwei", beside: null });
    expect(screen.getByText("Antwort Zwei")).toBeTruthy();
    expect(screen.queryByText("Antwort Eins")).toBeNull();
  });
});

it("offers skills after a slash, also inside a sentence, and sends the chosen one with the message", async () => {
  const user = await show();
  const { useStudioSkills } = await import("../skills/lib/skills-store");
  useStudioSkills.setState({ load: async () => undefined, status: "ready", skills: [
    { name: "takt", description: "Text im Takt", files: 1, url: "https://github.com/a/b", commit: null, license: "MIT", installed: 1, enabled: true },
    { name: "aus", description: "Abgeschaltet", files: 1, url: "https://github.com/a/c", commit: null, license: null, installed: 1, enabled: false },
  ] });
  await user.type(await field(), "Bau das Intro /");
  expect(screen.getAllByRole("option").map((option) => option.querySelector("span")?.textContent)).toEqual(["takt", "Skills verwalten"]);
  await user.keyboard("{Enter}{Enter}");
  const answer = await turn(1);
  const context = answer.messages.at(-1)?.content.find((block) => block.type === "text" && block.text.startsWith("Studio-Kontext:"));
  expect(context?.type === "text" && JSON.parse(context.text.slice("Studio-Kontext:".length)).skills).toEqual([{ name: "takt", description: "Text im Takt" }]);
  expect(await screen.findByText("takt")).toBeTruthy();
});
