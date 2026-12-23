import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, expect, it, vi } from "vitest";
import { useFeedbackStore } from "@/features/feedback/lib/feedback-store";
import { useGuideStore } from "@/features/guide/lib/guide-store";
import type { GuideRun } from "@/features/guide/types/guide-run";
import { useChatPanelStore } from "@/stores/chat-panel-store";
import { AppShell } from "./app-shell";

const chat = vi.hoisted(() => ({ fails: false }));
beforeEach(() => {
  useChatPanelStore.setState({ open: null });
  useFeedbackStore.setState({ drafts: [], formId: null, request: null, screenshots: {} });
});
vi.mock("@/features/ai-chat/AiChatPanel", async (original) => {
  const { AiChatPanel } = await original<typeof import("@/features/ai-chat/AiChatPanel")>();
  return { AiChatPanel: (props: Parameters<typeof AiChatPanel>[0]) => {
    if (chat.fails) throw new Error("Chat failed");
    return <AiChatPanel {...props} />;
  } };
});

it("navigates to editor panels through the command palette and opens the settings page", async () => {
  const user = userEvent.setup();
  const scroll = vi.fn();
  render(<AppShell><section className="library-panel" aria-label="Projektinhalt">Medien</section></AppShell>);
  const panel = screen.getByRole("region", { name: "Projektinhalt" });
  panel.scrollIntoView = scroll;
  await user.click(screen.getByRole("button", { name: "Befehle suchen …" }));
  await user.click(await screen.findByRole("option", { name: /Bibliothek/ }));
  expect(document.activeElement).toBe(panel);
  expect(scroll).toHaveBeenCalled();
  expect(screen.queryByRole("group", { name: "Erscheinungsbild" })).toBeNull();
  await user.click(within(screen.getByRole("navigation", { name: "Hauptnavigation" })).getByRole("button", { name: "Einstellungen" }));
  expect(window.location.hash).toBe("#/settings/general");
});

it("makes room for a guide when the chat covers the editor in a small window", async () => {
  const narrow = vi.spyOn(window, "matchMedia").mockImplementation((query) => Object.assign(new EventTarget(), { matches: query.includes("max-width"), media: query }) as unknown as MediaQueryList);
  render(<QueryClientProvider client={new QueryClient()}><AppShell>Editor</AppShell></QueryClientProvider>);
  act(() => useChatPanelStore.setState({ open: true }));
  const run = { id: "guide", status: "running" } as unknown as GuideRun;
  act(() => useGuideStore.setState({ run }));
  expect(useChatPanelStore.getState().open).toBe(false);
  act(() => useGuideStore.setState({ run: null }));
  narrow.mockImplementation((query) => Object.assign(new EventTarget(), { matches: false, media: query }) as unknown as MediaQueryList);
  act(() => { useChatPanelStore.setState({ open: true }); useGuideStore.setState({ run }); });
  expect(useChatPanelStore.getState().open).toBe(true);
  act(() => useGuideStore.setState({ run: null }));
  narrow.mockRestore();
});

it("filters workspace search results and handles empty results", async () => {
  const user = userEvent.setup();
  Element.prototype.scrollIntoView = vi.fn();
  render(<AppShell>Editor</AppShell>);
  await user.click(screen.getByRole("button", { name: "Befehle suchen …" }));
  await user.type(screen.getByRole("combobox"), "xyz");
  expect(screen.getByText("Keine passenden Befehle gefunden.").textContent).toContain("Keine passenden Befehle");
  await user.click(screen.getByRole("button", { name: "Schließen: Befehlszentrale" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

});

it("opens the existing command palette with Ctrl+Shift+P and navigates with the keyboard", async () => {
  Element.prototype.scrollIntoView = vi.fn();
  const user = userEvent.setup();
  render(<AppShell><section className="library-panel" aria-label="Projektinhalt">Medien</section></AppShell>);
  await user.keyboard("{Control>}{Shift>}p{/Shift}{/Control}");
  expect(await screen.findByRole("dialog", { name: "Befehlszentrale" })).toBeTruthy();
  await user.click(screen.getByRole("combobox"));
  await user.type(screen.getByRole("combobox"), "Bibliothek");
  await user.keyboard("{ArrowDown}{Enter}");
  expect(document.activeElement).toBe(screen.getByRole("region", { name: "Projektinhalt" }));
});

it("keeps the workspace usable when the chat panel fails to render", async () => {
  const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
  const user = userEvent.setup();
  chat.fails = true;
  try {
    render(<AppShell><section aria-label="Projektinhalt">Medien</section></AppShell>);
    await user.click(screen.getByRole("button", { name: "KI-Chat" }));
    expect(await screen.findByRole("alert", { name: "KI-Chat" })).toBeTruthy();
    expect(screen.getByRole("region", { name: "Projektinhalt" }).textContent).toBe("Medien");
    await user.click(screen.getByRole("button", { name: "KI-Chat" }));
    expect(screen.queryByRole("alert", { name: "KI-Chat" })).toBeNull();
  } finally { chat.fails = false; consoleError.mockRestore(); }
});

it("offers the report in the command palette even before the editor is ready", async () => {
  Element.prototype.scrollIntoView = vi.fn();
  const user = userEvent.setup();
  render(<QueryClientProvider client={new QueryClient()}><AppShell>Editor</AppShell></QueryClientProvider>);
  await user.click(screen.getByRole("button", { name: "Befehle suchen …" }));
  await user.type(screen.getByRole("combobox"), "Bug");
  await user.click(await screen.findByRole("option", { name: /Problem melden/ }));
  expect(useFeedbackStore.getState().request).toEqual({ error: null });
  expect(useChatPanelStore.getState().open).toBe(true);
});

it("reports a crashed chat through the form without AI", async () => {
  const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
  const user = userEvent.setup();
  chat.fails = true;
  try {
    render(<QueryClientProvider client={new QueryClient()}><AppShell>Editor</AppShell></QueryClientProvider>);
    await user.click(screen.getByRole("button", { name: "KI-Chat" }));
    await user.click(screen.getByRole("button", { name: "Problem melden" }));
    expect(await screen.findByRole("complementary", { name: "Problem melden" }, { timeout: 10_000 })).toBeTruthy();
    expect((await screen.findByLabelText<HTMLTextAreaElement>("Fehlermeldungen bearbeiten")).value).toContain("Chat failed");
  } finally { chat.fails = false; consoleError.mockRestore(); }
});
