import { message as askUser, open } from "@tauri-apps/plugin-dialog";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ToolUseBlock } from "@/features/ai-chat/types/ai-chat";
import { MotionProvider } from "@/providers/motion-provider";
import { useAiActivityStore } from "@/stores/ai-activity-store";
import { useProjectStore } from "@/stores/project-store";
import { useRecordingStore } from "@/stores/recording-store";
import { initialStudioData } from "../lib/studio-state";
import { useStudioStore } from "../lib/studio-store";
import { useStudioStyles } from "../lib/studio-styles-store";
import { answerInvoke, createFakeStudio } from "../test/fake-studio";
import type { FakeStudio } from "../types/studio-test-backend";
import { StudioConversation } from "./StudioConversation";

const mocks = vi.hoisted(() => ({ invoke: vi.fn(), events: new Map<string, (event: { payload: unknown }) => void>(), drop: null as ((event: { payload: unknown }) => void) | null, toast: vi.fn() }));
vi.mock("@tauri-apps/api/core", () => ({ invoke: mocks.invoke, isTauri: () => true, Channel: class { onmessage: (event: unknown) => void = () => undefined; } }));
vi.mock("@tauri-apps/api/event", () => ({ emit: async () => undefined, listen: async (name: string, handler: (event: { payload: unknown }) => void) => { mocks.events.set(name, handler); return () => undefined; } }));
vi.mock("@tauri-apps/api/webview", () => ({ getCurrentWebview: () => ({ onDragDropEvent: async (handler: (event: { payload: unknown }) => void) => { mocks.drop = handler; return () => undefined; } }) }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ message: vi.fn(), save: vi.fn(async () => null), open: vi.fn() }));
vi.mock("@/lib/toast", () => ({ toast: Object.assign(mocks.toast, { error: mocks.toast, info: mocks.toast, success: mocks.toast, warning: mocks.toast }) }));

const STYLES = [
  { id: "warm", name: "Warm", description: "Ruhig", instructions: "Creme", builtin: true, image: null },
  { id: "eigen", name: "Café", description: "Eigener", instructions: "Links", builtin: false, image: null },
];
const PROJECT = "C:\\Videos\\Eins\\Eins.ecproj";

let studio: FakeStudio;
let cli: { ready: boolean; hint: string | null; command: string | null };

const state = () => useStudioStore.getState();
const field = () => screen.findByRole<HTMLTextAreaElement>("combobox", { name: "Nachricht" });
const use = (id: string, name: string, input: unknown): ToolUseBlock => ({ type: "tool_use", id, name, input });

async function show() {
  const user = userEvent.setup();
  render(<MotionProvider><QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><StudioConversation /></QueryClientProvider></MotionProvider>);
  if (cli.ready) await waitFor(() => expect(state().target).not.toBeNull());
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
  cli = { ready: true, hint: null, command: null };
  mocks.invoke.mockImplementation(async (command: string, args: Record<string, unknown> = {}) => {
    if (command === "ai_profiles") return [{ id: "codex", label: "ChatGPT (über Codex)", needsKey: false, ready: true, baseUrl: null, defaultModel: "default" }];
    if (command === "ai_models") return ["default"];
    if (command === "ai_cli_status") return cli;
    if (command === "ai_key_status") return { set: false, last4: null };
    if (command === "license_status") return { state: "trial", daysLeft: 14 };
    if (command === "studio_styles") return STYLES;
    if (command === "studio_style_save") return args.style;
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

  it("sends with Enter, keeps Shift and Enter for a new line and recalls the last message with the arrow", async () => {
    const user = await show();
    await user.type(await field(), "Zeile eins{Shift>}{Enter}{/Shift}Zeile zwei{Enter}");
    const answer = await turn(1);
    expect(screen.getByText(/Zeile eins/).textContent).toBe("Zeile eins\nZeile zwei");
    expect((await field()).value).toBe("");
    act(() => answer.finish());
    expect(await screen.findByText("Fertig.")).toBeTruthy();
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
    const first = screen.getByRole("region", { name: "Version 1" });
    const restore = within(first).getByRole("button", { name: "Zurück zu diesem Stand" });
    await user.click(restore);
    expect(await within(first).findByText("Aktueller Stand")).toBeTruthy();
    expect(document.activeElement).toBe(restore);
    expect(screen.getByText("Version 1 zurückgeholt")).toBeTruthy();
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
