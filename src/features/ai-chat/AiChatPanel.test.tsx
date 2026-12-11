import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AiChatPanel } from "./AiChatPanel";

const mocks = vi.hoisted(() => ({ openIssueDraft: vi.fn(), invoke: vi.fn(), toastError: vi.fn(), keychain: { key: null as string | null, broken: false } }));
vi.mock("./lib/issue-link", () => ({ openIssueDraft: mocks.openIssueDraft }));
vi.mock("sonner", () => ({ toast: { error: mocks.toastError } }));
vi.mock("@tauri-apps/api/core", () => ({ invoke: mocks.invoke, isTauri: () => true, Channel: class {} }));

const KEY = "sk-ant-test-key";
const LEGACY = "l8editor:anthropic-key";
const draft = { kind: "bug", title: "Timeline: Zoom springt zurück", body: "### Beschreibung\nZoom springt." };
const anthropic = vi.fn();

function status() {
  return { set: mocks.keychain.key !== null, last4: mocks.keychain.key?.slice(-4) ?? null };
}

function reply(...content: unknown[]) {
  return content;
}

function agentTurn(content: unknown) {
  if (content && typeof content === "object" && "pendingResults" in content) return content;
  return { messages: [{ role: "assistant", content }], pendingResults: [] };
}

beforeEach(() => {
  localStorage.clear();
  mocks.keychain.key = null;
  mocks.keychain.broken = false;
  mocks.invoke.mockImplementation(async (command: string, args: { key?: string; messages?: unknown }) => {
    if (command === "ai_agent") return agentTurn(await anthropic(args));
    if (mocks.keychain.broken) throw "Der System-Schlüsselbund ist nicht verfügbar.";
    if (command === "ai_key_set") mocks.keychain.key = args.key ?? null;
    if (command === "ai_key_delete") mocks.keychain.key = null;
    return status();
  });
});
afterEach(() => { vi.restoreAllMocks(); anthropic.mockReset(); mocks.invoke.mockReset(); mocks.openIssueDraft.mockReset(); mocks.toastError.mockReset(); });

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
