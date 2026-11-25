import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { AppShell } from "./app-shell";

const chat = vi.hoisted(() => ({ fails: false }));
vi.mock("@/features/ai-chat/AiChatPanel", async (original) => {
  const { AiChatPanel } = await original<typeof import("@/features/ai-chat/AiChatPanel")>();
  return { AiChatPanel: (props: Parameters<typeof AiChatPanel>[0]) => {
    if (chat.fails) throw new Error("Chat failed");
    return <AiChatPanel {...props} />;
  } };
});

it("navigates to editor panels through the command palette and exposes the central settings destinations", async () => {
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
  await user.click(screen.getByRole("button", { name: "Einstellungen" }));
  expect(screen.getByRole("link", { name: /App & Updates/ }).getAttribute("href")).toBe("#/settings/desktop");
  expect(screen.queryByRole("group", { name: "Erscheinungsbild" })).toBeNull();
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
    expect(screen.getByRole("alert", { name: "KI-Chat" })).toBeTruthy();
    expect(screen.getByRole("region", { name: "Projektinhalt" }).textContent).toBe("Medien");
    await user.click(screen.getByRole("button", { name: "KI-Chat" }));
    expect(screen.queryByRole("alert", { name: "KI-Chat" })).toBeNull();
  } finally { chat.fails = false; consoleError.mockRestore(); }
});
