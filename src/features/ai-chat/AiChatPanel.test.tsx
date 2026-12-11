import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AiChatPanel } from "./AiChatPanel";

const mocks = vi.hoisted(() => ({ openIssueDraft: vi.fn(), invoke: vi.fn(), toastError: vi.fn(), keychain: { key: null as string | null, broken: false }, events: new Map<string, (event: { payload: unknown }) => void>() }));
vi.mock("@tauri-apps/api/event", () => ({
  listen: vi.fn(async (name: string, handler: (event: { payload: unknown }) => void) => {
    mocks.events.set(name, handler);
    return () => mocks.events.delete(name);
  }),
}));
vi.mock("./lib/issue-link", () => ({ openIssueDraft: mocks.openIssueDraft }));
vi.mock("sonner", () => ({ toast: { error: mocks.toastError } }));
vi.mock("@tauri-apps/api/core", () => ({ invoke: mocks.invoke, isTauri: () => true, Channel: class {} }));

const KEY = "sk-ant-test-key";
const LEGACY = "l8editor:anthropic-key";
const draft = { kind: "bug", title: "Timeline: Zoom springt zurück", body: "### Beschreibung\nZoom springt." };
const anthropic = vi.fn();
const models = vi.fn();

function status() {
  return { set: mocks.keychain.key !== null, last4: mocks.keychain.key?.slice(-4) ?? null };
}

function reply(...content: unknown[]) {
  return content;
}

const PROFILES = [
  { id: "anthropic", label: "Anthropic", needsKey: true, ready: true, defaultModel: "claude-sonnet-5-5" },
  { id: "ollama", label: "Ollama", needsKey: false, ready: true, defaultModel: null },
];

function agentTurn(content: unknown) {
  if (content && typeof content === "object" && "pendingResults" in content) return { undoable: false, ...content };
  return { messages: [{ role: "assistant", content }], pendingResults: [], undoable: false };
}

beforeEach(() => {
  localStorage.clear();
  mocks.keychain.key = null;
  mocks.keychain.broken = false;
  mocks.invoke.mockImplementation(async (command: string, args: { key?: string; messages?: unknown }) => {
    if (command === "ai_agent") return agentTurn(await anthropic(args));
    if (command === "ai_profiles") return PROFILES;
    if (command === "ai_models") return models(args);
    if (command === "ai_confirm" || command === "ai_undo_answer" || command === "ai_cancel") return true;
    if (mocks.keychain.broken) throw "Der System-Schlüsselbund ist nicht verfügbar.";
    if (command === "ai_key_set") mocks.keychain.key = args.key ?? null;
    if (command === "ai_key_delete") mocks.keychain.key = null;
    return status();
  });
});
afterEach(() => { vi.restoreAllMocks(); anthropic.mockReset(); models.mockReset(); mocks.events.clear(); localStorage.clear(); mocks.invoke.mockReset(); mocks.openIssueDraft.mockReset(); mocks.toastError.mockReset(); });

it("stores the key in the system keychain and validates its format", async () => {
  const user = userEvent.setup();
  render(<AiChatPanel open onClose={vi.fn()} />);
  await user.type(await screen.findByLabelText("Anthropic-API-Key"), "falsch");
  await user.click(screen.getByRole("button", { name: "Speichern" }));
  expect(screen.getByRole("alert").textContent).toContain("sk-ant-");
  await user.clear(screen.getByLabelText("Anthropic-API-Key"));
  await user.type(screen.getByLabelText("Anthropic-API-Key"), KEY);
  await user.click(screen.getByRole("button", { name: "Speichern" }));
  expect(await screen.findByLabelText("Nachricht")).toBeTruthy();
  expect(mocks.keychain.key).toBe(KEY);
  expect(localStorage.getItem(LEGACY)).toBeNull();
});

it("moves a key from local storage into the keychain once and deletes it there", async () => {
  localStorage.setItem(LEGACY, KEY);
  render(<AiChatPanel open onClose={vi.fn()} />);
  expect(await screen.findByLabelText("Nachricht")).toBeTruthy();
  expect(mocks.invoke).toHaveBeenCalledWith("ai_key_set", { provider: "anthropic", key: KEY });
  expect(localStorage.getItem(LEGACY)).toBeNull();
});

it("removes the key from the keychain", async () => {
  mocks.keychain.key = KEY;
  const user = userEvent.setup();
  render(<AiChatPanel open onClose={vi.fn()} />);
  await user.click(await screen.findByRole("button", { name: "API-Key entfernen" }));
  expect(await screen.findByLabelText("Anthropic-API-Key")).toBeTruthy();
  expect(mocks.keychain.key).toBeNull();
});

it("drops a legacy key the keychain refuses and says why", async () => {
  localStorage.setItem(LEGACY, "sk-ant-abc def");
  mocks.invoke.mockImplementation(async (command: string) => {
    if (command === "ai_key_set") throw "Der API-Key ist ungültig.";
    return status();
  });
  render(<AiChatPanel open onClose={vi.fn()} />);
  expect((await screen.findByRole("alert")).textContent).toContain("ungültig");
  expect(localStorage.getItem(LEGACY)).toBeNull();
});

it("keeps the conversation and reports it when removing the key fails", async () => {
  mocks.keychain.key = KEY;
  const user = userEvent.setup();
  render(<AiChatPanel open onClose={vi.fn()} />);
  const remove = await screen.findByRole("button", { name: "API-Key entfernen" });
  mocks.keychain.broken = true;
  await user.click(remove);
  await waitFor(() => expect(mocks.toastError).toHaveBeenCalled());
  expect(screen.queryByLabelText("Anthropic-API-Key")).toBeNull();
  expect(mocks.toastError).toHaveBeenCalledWith("Der System-Schlüsselbund ist nicht verfügbar.");
});

it("cancels the running request in Rust when the conversation is reset", async () => {
  mocks.keychain.key = KEY;
  const user = userEvent.setup();
  anthropic.mockReturnValueOnce(new Promise(() => {}));
  render(<AiChatPanel open onClose={vi.fn()} />);
  await user.type(await screen.findByLabelText("Nachricht"), "Zoom spinnt{Enter}");
  await user.click(screen.getByRole("button", { name: "Neues Gespräch" }));
  const sent = mocks.invoke.mock.calls.find(([command]) => command === "ai_agent");
  expect(mocks.invoke).toHaveBeenCalledWith("ai_cancel", { id: sent?.[1].id });
});

it("reports a missing keychain instead of offering the chat", async () => {
  mocks.keychain.broken = true;
  render(<AiChatPanel open onClose={vi.fn()} />);
  expect((await screen.findByRole("alert")).textContent).toContain("Schlüsselbund");
  expect(screen.queryByLabelText("Nachricht")).toBeNull();
});

it("asks follow-ups, opens a confirmed draft on GitHub and continues with the result", async () => {
  mocks.keychain.key = KEY;
  const user = userEvent.setup();
  anthropic
    .mockResolvedValueOnce(reply({ type: "text", text: "Wann passiert das?" }))
    .mockResolvedValueOnce(reply({ type: "tool_use", id: "tool-1", name: "draft_issue", input: draft }))
    .mockResolvedValueOnce(reply({ type: "text", text: "Entwurf ist geöffnet." }));
  mocks.openIssueDraft.mockResolvedValue("https://github.com/o/r/issues/new");
  render(<AiChatPanel open onClose={vi.fn()} />);

  await user.type(await screen.findByLabelText("Nachricht"), "Zoom spinnt{Enter}");
  expect(await screen.findByText("Wann passiert das?")).toBeTruthy();
  await user.type(screen.getByLabelText("Nachricht"), "Immer beim Scrollen{Enter}");
  await user.click(await screen.findByRole("button", { name: "Auf GitHub öffnen" }));

  expect(mocks.openIssueDraft).toHaveBeenCalledWith(draft);
  expect(await screen.findByText("Auf GitHub geöffnet")).toBeTruthy();
  expect(await screen.findByText("Entwurf ist geöffnet.")).toBeTruthy();
  const [sent] = anthropic.mock.calls[2];
  expect(JSON.stringify(sent)).not.toContain(KEY);
  expect(sent.messages.at(-1).content[0]).toMatchObject({ type: "tool_result", tool_use_id: "tool-1" });
});

it("answers a pending draft when the user writes instead and keeps errors retryable", async () => {
  mocks.keychain.key = KEY;
  const user = userEvent.setup();
  anthropic
    .mockResolvedValueOnce(reply({ type: "tool_use", id: "tool-1", name: "draft_issue", input: draft }))
    .mockRejectedValueOnce("Anthropic ist gerade überlastet. Bitte erneut versuchen.")
    .mockResolvedValueOnce(reply({ type: "text", text: "Angepasst." }));
  render(<AiChatPanel open onClose={vi.fn()} />);

  await user.type(await screen.findByLabelText("Nachricht"), "Zoom spinnt{Enter}");
  await screen.findByRole("button", { name: "Auf GitHub öffnen" });
  await user.type(screen.getByLabelText("Nachricht"), "Titel bitte kürzer{Enter}");
  expect((await screen.findByRole("alert")).textContent).toContain("überlastet");
  expect(screen.getByText("Verworfen")).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Erneut versuchen" }));
  expect(await screen.findByText("Angepasst.")).toBeTruthy();
  const [sent] = anthropic.mock.calls[2];
  expect(sent.messages.at(-1).content.map((block: { type: string }) => block.type)).toEqual(["tool_result", "text"]);
  await waitFor(() => expect(mocks.openIssueDraft).not.toHaveBeenCalled());
});

it("shows the agent's answer after its tool steps and answers left-over tool calls with the next message", async () => {
  mocks.keychain.key = KEY;
  const user = userEvent.setup();
  anthropic
    .mockResolvedValueOnce({
      messages: [
        { role: "assistant", content: [{ type: "tool_use", id: "t1", name: "command_run", input: { id: "comp.new" } }] },
        { role: "user", content: [{ type: "tool_result", tool_use_id: "t1", content: "{\"comp\":1}" }] },
        { role: "assistant", content: [{ type: "text", text: "Zu viele Schritte." }, { type: "tool_use", id: "t2", name: "get_project", input: {} }] },
      ],
      pendingResults: [{ type: "tool_result", tool_use_id: "t2", content: "Nicht ausgeführt", is_error: true }],
    })
    .mockResolvedValueOnce(reply({ type: "text", text: "Weiter." }));
  render(<AiChatPanel open onClose={vi.fn()} />);

  await user.type(await screen.findByLabelText("Nachricht"), "Leg eine Komposition an{Enter}");
  expect(await screen.findByText("Zu viele Schritte.")).toBeTruthy();
  await user.type(screen.getByLabelText("Nachricht"), "Mach weiter{Enter}");
  expect(await screen.findByText("Weiter.")).toBeTruthy();
  const [sent] = anthropic.mock.calls[1];
  expect(sent.messages).toHaveLength(5);
  expect(sent.messages.at(-1).content.map((block: { type: string; tool_use_id?: string }) => block.tool_use_id ?? block.type)).toEqual(["t2", "text"]);
});

it("shows tool steps with their outcome and takes a whole answer back", async () => {
  mocks.keychain.key = KEY;
  const user = userEvent.setup();
  anthropic.mockResolvedValueOnce({
    messages: [
      { role: "assistant", content: [{ type: "tool_use", id: "t1", name: "command_run", input: { id: "comp.new" } }, { type: "tool_use", id: "t2", name: "add_effect", input: { effect: "Glow" } }] },
      { role: "user", content: [{ type: "tool_result", tool_use_id: "t1", content: "{}" }, { type: "tool_result", tool_use_id: "t2", content: "Unbekannter Effekt", is_error: true }] },
      { role: "assistant", content: [{ type: "text", text: "Komposition angelegt." }] },
    ],
    pendingResults: [],
    undoable: true,
  });
  render(<AiChatPanel open onClose={vi.fn()} />);

  await user.type(await screen.findByLabelText("Nachricht"), "Neue Komposition mit Glow{Enter}");
  expect(await screen.findByText("Komposition angelegt.")).toBeTruthy();
  const steps = screen.getAllByRole("listitem");
  expect(steps.map((step) => step.dataset.status)).toEqual(["done", "error"]);
  expect(steps[0].textContent).toContain("comp.new");
  expect(steps[1].textContent).toContain("Unbekannter Effekt");
  const sent = mocks.invoke.mock.calls.find(([command]) => command === "ai_agent");
  await user.click(screen.getByRole("button", { name: "Rückgängig" }));
  expect(mocks.invoke).toHaveBeenCalledWith("ai_undo_answer", { id: sent?.[1].id });
  await waitFor(() => expect(screen.queryByRole("button", { name: "Rückgängig" })).toBeNull());
});

it("asks before a confirm tool runs and sends the answer to Rust", async () => {
  mocks.keychain.key = KEY;
  const user = userEvent.setup();
  render(<AiChatPanel open onClose={vi.fn()} />);
  await screen.findByLabelText("Nachricht");
  await waitFor(() => expect(mocks.events.has("ai:confirm")).toBe(true));

  act(() => mocks.events.get("ai:confirm")?.({ payload: { id: "confirm-1", tool: "save_project", args: { path: "/a.ecproj" } } }));
  const dialog = await screen.findByRole("alertdialog");
  expect(dialog.textContent).toContain("save_project");
  expect(dialog.textContent).toContain("/a.ecproj");
  await user.click(screen.getByRole("button", { name: "Ausführen" }));
  expect(mocks.invoke).toHaveBeenCalledWith("ai_confirm", { id: "confirm-1", approve: true });

  act(() => mocks.events.get("ai:confirm")?.({ payload: { id: "confirm-2", tool: "run_script", args: {} } }));
  await screen.findByRole("alertdialog");
  await user.click(screen.getByRole("button", { name: "Ablehnen" }));
  expect(mocks.invoke).toHaveBeenCalledWith("ai_confirm", { id: "confirm-2", approve: false });
  expect(mocks.invoke).not.toHaveBeenCalledWith("ai_confirm", { id: "confirm-1", approve: false });
  await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
});

it("switches to a local profile without a key and reports a missing server", async () => {
  const user = userEvent.setup();
  models.mockRejectedValueOnce("Ollama ist nicht erreichbar.");
  render(<AiChatPanel open onClose={vi.fn()} />);
  expect(await screen.findByLabelText("Anthropic-API-Key")).toBeTruthy();

  await user.click(await screen.findByRole("combobox", { name: "Anbieter" }));
  await user.click(await screen.findByRole("option", { name: "Ollama" }));
  expect((await screen.findByRole("alert")).textContent).toContain("nicht erreichbar");
  expect(screen.queryByLabelText("Anthropic-API-Key")).toBeNull();
  expect(localStorage.getItem("l8editor:ai-profile")).toBe("ollama");
});
