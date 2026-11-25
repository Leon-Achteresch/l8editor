import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AiChatPanel } from "./AiChatPanel";

const mocks = vi.hoisted(() => ({ openIssueDraft: vi.fn() }));
vi.mock("./lib/issue-link", () => ({ openIssueDraft: mocks.openIssueDraft }));

const KEY = "sk-ant-test-key";
const draft = { kind: "bug", title: "Timeline: Zoom springt zurück", body: "### Beschreibung\nZoom springt." };

function reply(...content: unknown[]) {
  return Response.json({ content, stop_reason: "end_turn" });
}

beforeEach(() => localStorage.clear());
afterEach(() => { vi.restoreAllMocks(); mocks.openIssueDraft.mockReset(); });

it("stores the BYOK key locally and validates its format", async () => {
  const user = userEvent.setup();
  render(<AiChatPanel open onClose={vi.fn()} />);
  await user.type(screen.getByLabelText("Anthropic-API-Key"), "falsch");
  await user.click(screen.getByRole("button", { name: "Speichern" }));
  expect(screen.getByRole("alert").textContent).toContain("sk-ant-");
  await user.clear(screen.getByLabelText("Anthropic-API-Key"));
  await user.type(screen.getByLabelText("Anthropic-API-Key"), KEY);
  await user.click(screen.getByRole("button", { name: "Speichern" }));
  expect(localStorage.getItem("l8editor:anthropic-key")).toBe(KEY);
  expect(screen.getByLabelText("Nachricht")).toBeTruthy();
});

it("asks follow-ups, opens a confirmed draft on GitHub and continues with the result", async () => {
  localStorage.setItem("l8editor:anthropic-key", KEY);
  const user = userEvent.setup();
  const anthropic = vi.spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(reply({ type: "text", text: "Wann passiert das?" }))
    .mockResolvedValueOnce(reply({ type: "tool_use", id: "tool-1", name: "draft_issue", input: draft }))
    .mockResolvedValueOnce(reply({ type: "text", text: "Entwurf ist geöffnet." }));
  mocks.openIssueDraft.mockResolvedValue("https://github.com/o/r/issues/new");
  render(<AiChatPanel open onClose={vi.fn()} />);

  await user.type(screen.getByLabelText("Nachricht"), "Zoom spinnt{Enter}");
  expect(await screen.findByText("Wann passiert das?")).toBeTruthy();
  await user.type(screen.getByLabelText("Nachricht"), "Immer beim Scrollen{Enter}");
  await user.click(await screen.findByRole("button", { name: "Auf GitHub öffnen" }));

  expect(mocks.openIssueDraft).toHaveBeenCalledWith(draft);
  expect(await screen.findByText("Auf GitHub geöffnet")).toBeTruthy();
  expect(await screen.findByText("Entwurf ist geöffnet.")).toBeTruthy();
  const [, init] = anthropic.mock.calls[2];
  expect(new Headers(init?.headers).get("x-api-key")).toBe(KEY);
  const sent = JSON.parse(String(init?.body));
  expect(sent.messages.at(-1).content[0]).toMatchObject({ type: "tool_result", tool_use_id: "tool-1" });
});

it("answers a pending draft when the user writes instead and keeps errors retryable", async () => {
  localStorage.setItem("l8editor:anthropic-key", KEY);
  const user = userEvent.setup();
  const anthropic = vi.spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(reply({ type: "tool_use", id: "tool-1", name: "draft_issue", input: draft }))
    .mockResolvedValueOnce(Response.json({ error: { message: "overloaded" } }, { status: 529 }))
    .mockResolvedValueOnce(reply({ type: "text", text: "Angepasst." }));
  render(<AiChatPanel open onClose={vi.fn()} />);

  await user.type(screen.getByLabelText("Nachricht"), "Zoom spinnt{Enter}");
  await screen.findByRole("button", { name: "Auf GitHub öffnen" });
  await user.type(screen.getByLabelText("Nachricht"), "Titel bitte kürzer{Enter}");
  expect((await screen.findByRole("alert")).textContent).toContain("überlastet");
  expect(screen.getByText("Verworfen")).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Erneut versuchen" }));
  expect(await screen.findByText("Angepasst.")).toBeTruthy();
  const sent = JSON.parse(String(anthropic.mock.calls[2][1]?.body));
  expect(sent.messages.at(-1).content.map((block: { type: string }) => block.type)).toEqual(["tool_result", "text"]);
  await waitFor(() => expect(mocks.openIssueDraft).not.toHaveBeenCalled());
});
