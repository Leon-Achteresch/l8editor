import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render as renderBare, screen, waitFor, within } from "@testing-library/react";
import type { ReactElement } from "react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useEditorStageStore } from "@/stores/editor-stage-store";
import { AiChatPanel } from "./AiChatPanel";
import { SUGGESTIONS } from "./lib/suggestions";

const mocks = vi.hoisted(() => ({ openIssueDraft: vi.fn(), invoke: vi.fn(), toastError: vi.fn(), keychain: { key: null as string | null, broken: false, endpoint: null as string | null }, events: new Map<string, (event: { payload: unknown }) => void>() }));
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
const license = { status: { state: "trial", daysLeft: 14 } as Record<string, unknown> };

function render(ui: ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderBare(ui, { wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider> });
}
const LEGACY = "l8editor:anthropic-key";
const draft = { kind: "bug", title: "Timeline: Zoom springt zurück", body: "### Beschreibung\nZoom springt." };
const anthropic = vi.fn();
const models = vi.fn();
const toolSupport = vi.fn();

function status() {
  return { set: mocks.keychain.key !== null, last4: mocks.keychain.key?.slice(-4) ?? null };
}

function reply(...content: unknown[]) {
  return content;
}

function profiles() {
  return [
    { id: "anthropic", label: "Anthropic", needsKey: true, ready: mocks.keychain.key !== null, baseUrl: null, defaultModel: "claude-sonnet-5-5" },
    { id: "ollama", label: "Ollama", needsKey: false, ready: true, baseUrl: "http://localhost:11434/v1", defaultModel: null },
    { id: "custom", label: "Eigener Endpunkt", needsKey: false, ready: mocks.keychain.endpoint !== null, baseUrl: mocks.keychain.endpoint, defaultModel: null },
  ];
}

function agentTurn(content: unknown) {
  if (content && typeof content === "object" && "pendingResults" in content) return { undoable: false, ...content };
  return { messages: [{ role: "assistant", content }], pendingResults: [], undoable: false };
}

beforeEach(() => {
  localStorage.clear();
  mocks.keychain.key = null;
  mocks.keychain.broken = false;
  mocks.keychain.endpoint = null;
  license.status = { state: "trial", daysLeft: 14 };
  toolSupport.mockImplementation(async () => "tools");
  models.mockImplementation(async ({ profile }: { profile: string }) => (profile === "anthropic" ? ["claude-sonnet-5-5", "claude-opus-5-5"] : ["qwen3:8b", "llama3.1:8b"]));
  mocks.invoke.mockImplementation(async (command: string, args: { key?: string | null; messages?: unknown; baseUrl?: string }) => {
    if (command === "ai_agent") return agentTurn(await anthropic(args));
    if (command === "license_status") return license.status;
    if (command === "ai_profiles") return profiles();
    if (command === "ai_custom_endpoint_set") { mocks.keychain.endpoint = args.baseUrl ?? null; return profiles(); }
    if (command === "ai_custom_endpoint_delete") { mocks.keychain.endpoint = null; return profiles(); }
    if (command === "ai_models") return models(args);
    if (command === "ai_model_tools") return toolSupport(args);
    if (command === "ai_confirm" || command === "ai_undo_answer" || command === "ai_cancel") return true;
    if (mocks.keychain.broken) throw "Der System-Schlüsselbund ist nicht verfügbar.";
    if (command === "ai_key_set") mocks.keychain.key = args.key ?? null;
    if (command === "ai_key_delete") mocks.keychain.key = null;
    return status();
  });
});
afterEach(() => { toolSupport.mockReset(); useEditorStageStore.getState().setStage("empty"); vi.restoreAllMocks(); anthropic.mockReset(); models.mockReset(); mocks.events.clear(); localStorage.clear(); mocks.invoke.mockReset(); mocks.openIssueDraft.mockReset(); mocks.toastError.mockReset(); });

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

async function choose(user: ReturnType<typeof userEvent.setup>, name: string, option: string) {
  await user.click(await screen.findByRole("combobox", { name }));
  await user.click(await screen.findByRole("option", { name: option }));
}

it("sends with the chosen model and keeps the choice per profile", async () => {
  const user = userEvent.setup();
  mocks.keychain.key = KEY;
  anthropic.mockResolvedValue(reply({ type: "text", text: "Fertig." }));
  render(<AiChatPanel open onClose={vi.fn()} />);
  await waitFor(() => expect(screen.getByRole("combobox", { name: "Modell" }).textContent).toBe("claude-sonnet-5-5"));
  await choose(user, "Modell", "claude-opus-5-5");
  await user.type(screen.getByLabelText("Nachricht"), "Hallo{Enter}");
  await waitFor(() => expect(anthropic).toHaveBeenCalledWith(expect.objectContaining({ profile: "anthropic", model: "claude-opus-5-5" })));

  await choose(user, "Anbieter", "Ollama");
  await waitFor(() => expect(screen.getByRole("combobox", { name: "Modell" }).textContent).toBe("qwen3:8b"));
  await choose(user, "Modell", "llama3.1:8b");
  await choose(user, "Anbieter", "Anthropic");
  await waitFor(() => expect(screen.getByRole("combobox", { name: "Modell" }).textContent).toBe("claude-opus-5-5"));
  expect(localStorage.getItem("l8editor:ai-model:ollama")).toBe("llama3.1:8b");
});

it("falls back to the default when the stored model is gone", async () => {
  mocks.keychain.key = KEY;
  localStorage.setItem("l8editor:ai-model:anthropic", "claude-retired-1");
  localStorage.setItem("l8editor:ai-model:ollama", "gone:1b");
  const { unmount } = render(<AiChatPanel open onClose={vi.fn()} />);
  await waitFor(() => expect(models).toHaveBeenCalledWith({ profile: "anthropic" }));
  await waitFor(() => expect(screen.getByRole("combobox", { name: "Modell" }).textContent).toBe("claude-sonnet-5-5"));
  unmount();
  localStorage.setItem("l8editor:ai-profile", "ollama");
  render(<AiChatPanel open onClose={vi.fn()} />);
  await waitFor(() => expect(screen.getByRole("combobox", { name: "Modell" }).textContent).toBe("qwen3:8b"));
});

it("sets up a custom endpoint, rejects an invalid address and removes it again", async () => {
  const user = userEvent.setup();
  render(<AiChatPanel open onClose={vi.fn()} />);
  await choose(user, "Anbieter", "Eigener Endpunkt");
  await user.type(await screen.findByLabelText("Adresse"), "localhost:8000");
  await user.click(screen.getByRole("button", { name: "Speichern" }));
  expect(screen.getByRole("alert").textContent).toContain("Ungültige Adresse");
  expect(mocks.invoke).not.toHaveBeenCalledWith("ai_custom_endpoint_set", expect.anything());

  await user.clear(screen.getByLabelText("Adresse"));
  await user.type(screen.getByLabelText("Adresse"), "http://localhost:8000/v1");
  await user.click(screen.getByRole("button", { name: "Speichern" }));
  expect(mocks.invoke).toHaveBeenCalledWith("ai_custom_endpoint_set", { baseUrl: "http://localhost:8000/v1", key: null });
  expect(await screen.findByLabelText("Nachricht")).toBeTruthy();
  await waitFor(() => expect(screen.getByRole("combobox", { name: "Modell" }).textContent).toBe("qwen3:8b"));

  await user.click(screen.getByRole("button", { name: "Endpunkt entfernen" }));
  expect(await screen.findByLabelText("Adresse")).toBeTruthy();
  expect(mocks.invoke).toHaveBeenCalledWith("ai_custom_endpoint_delete");
  expect(screen.queryByLabelText("Nachricht")).toBeNull();
});

it("shows why the endpoint was refused and keeps the key optional", async () => {
  const user = userEvent.setup();
  render(<AiChatPanel open onClose={vi.fn()} />);
  await choose(user, "Anbieter", "Eigener Endpunkt");
  const original = mocks.invoke.getMockImplementation();
  mocks.invoke.mockImplementation(async (command: string, args: unknown) => {
    if (command === "ai_custom_endpoint_set") throw "Ungültige Adresse";
    return original?.(command, args);
  });
  await user.type(await screen.findByLabelText("Adresse"), "https://llm.example.com/v1");
  await user.type(screen.getByLabelText("API-Key (optional)"), "secret-key");
  await user.click(screen.getByRole("button", { name: "Speichern" }));
  expect((await screen.findByRole("alert")).textContent).toBe("Ungültige Adresse");
  expect(mocks.invoke).toHaveBeenCalledWith("ai_custom_endpoint_set", { baseUrl: "https://llm.example.com/v1", key: "secret-key" });
});

it("offers a new conversation when the conversation is too long for the model", async () => {
  mocks.keychain.key = KEY;
  const user = userEvent.setup();
  anthropic.mockRejectedValueOnce("Das Gespräch ist zu lang für dieses Modell.");
  render(<AiChatPanel open onClose={vi.fn()} />);

  await user.type(await screen.findByLabelText("Nachricht"), "Noch eine Änderung{Enter}");
  const alert = await screen.findByRole("alert");
  expect(alert.textContent).toContain("zu lang für dieses Modell");
  expect(within(alert).queryByRole("button", { name: "Erneut versuchen" })).toBeNull();
  await user.click(within(alert).getByRole("button", { name: "Neues Gespräch" }));
  expect(screen.queryByRole("alert")).toBeNull();
  expect(screen.queryByText("Noch eine Änderung")).toBeNull();
});

it("suggests prompts for the editor stage and only fills the message field", async () => {
  mocks.keychain.key = KEY;
  const user = userEvent.setup();
  act(() => useEditorStageStore.getState().setStage("selection"));
  render(<AiChatPanel open onClose={vi.fn()} />);

  const list = await screen.findByRole("list", { name: "Vorschläge" });
  expect(within(list).getAllByRole("button").map((button) => button.textContent)).toEqual([...SUGGESTIONS.selection]);
  await user.click(within(list).getByRole("button", { name: "Färbe die ausgewählte Ebene rot." }));
  const field = screen.getByLabelText("Nachricht");
  expect((field as HTMLTextAreaElement).value).toBe("Färbe die ausgewählte Ebene rot.");
  expect(document.activeElement).toBe(field);
  expect(anthropic).not.toHaveBeenCalled();

  act(() => useEditorStageStore.getState().setStage("empty"));
  expect(await within(list).findByRole("button", { name: SUGGESTIONS.empty[0] })).toBeTruthy();
  await waitFor(() => expect(within(list).queryByRole("button", { name: "Färbe die ausgewählte Ebene rot." })).toBeNull());

  anthropic.mockResolvedValueOnce(reply({ type: "text", text: "Erledigt." }));
  await user.type(field, "{Enter}");
  expect(await screen.findByText("Erledigt.")).toBeTruthy();
  expect(screen.queryByRole("list", { name: "Vorschläge" })).toBeNull();
});

it("retries an unreachable server and reports an empty model list", async () => {
  const user = userEvent.setup();
  localStorage.setItem("l8editor:ai-profile", "ollama");
  models.mockRejectedValueOnce("Ollama ist nicht erreichbar.").mockResolvedValueOnce([]);
  render(<AiChatPanel open onClose={vi.fn()} />);
  expect((await screen.findByRole("alert")).textContent).toContain("nicht erreichbar");
  await user.click(screen.getByRole("button", { name: "Erneut versuchen" }));
  expect((await screen.findByRole("alert")).textContent).toContain("kein Modell geladen");
  await user.click(screen.getByRole("button", { name: "Erneut versuchen" }));
  await waitFor(() => expect(screen.getByRole("combobox", { name: "Modell" }).textContent).toBe("qwen3:8b"));
  expect(screen.queryByRole("alert")).toBeNull();
});

it("shows the Pro gate instead of the chat once the trial has expired", async () => {
  mocks.keychain.key = KEY;
  license.status = { state: "expired" };
  render(<AiChatPanel open onClose={vi.fn()} />);
  expect((await screen.findByRole("link", { name: "Lizenz öffnen" })).getAttribute("href")).toBe("#/settings/license");
  expect(screen.queryByLabelText("Nachricht")).toBeNull();
  expect(mocks.invoke).not.toHaveBeenCalledWith("ai_models", expect.anything());
});

it("locks sending for a local model that cannot call tools but keeps the model choice usable", async () => {
  const user = userEvent.setup();
  localStorage.setItem("l8editor:ai-profile", "ollama");
  toolSupport.mockImplementation(async ({ model }: { model: string }) => (model === "qwen3:8b" ? "text" : "tools"));
  render(<AiChatPanel open onClose={vi.fn()} />);
  expect((await screen.findByRole("alert")).textContent).toContain("Dieses Modell kann keine Werkzeuge aufrufen.");
  await user.type(screen.getByLabelText("Nachricht"), "Hallo");
  expect(screen.getByRole("button", { name: "Senden" })).toHaveProperty("disabled", true);
  await user.click(screen.getByRole("button", { name: "Erneut versuchen" }));
  await waitFor(() => expect(toolSupport).toHaveBeenCalledWith({ profile: "ollama", model: "qwen3:8b", recheck: true }));
  await choose(user, "Modell", "llama3.1:8b");
  await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  expect(screen.getByRole("button", { name: "Senden" })).toHaveProperty("disabled", false);
  expect(toolSupport).toHaveBeenCalledWith({ profile: "ollama", model: "llama3.1:8b", recheck: false });
});
