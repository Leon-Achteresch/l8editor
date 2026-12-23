import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { AiConfirmHost } from "./AiConfirmHost";

const mocks = vi.hoisted(() => ({ toastError: vi.fn(), invoke: vi.fn(async () => true), events: new Map<string, (event: { payload: unknown }) => void>() }));
vi.mock("@tauri-apps/api/event", () => ({
  listen: vi.fn(async (name: string, handler: (event: { payload: unknown }) => void) => {
    mocks.events.set(name, handler);
    return () => mocks.events.delete(name);
  }),
}));
vi.mock("@/lib/toast", () => ({ toast: { error: mocks.toastError } }));
vi.mock("@tauri-apps/api/core", () => ({ invoke: mocks.invoke, isTauri: () => true }));

afterEach(() => { mocks.events.clear(); mocks.invoke.mockReset(); mocks.invoke.mockImplementation(async () => true); mocks.toastError.mockReset(); });

it("asks before a confirm tool runs and sends each answer to Rust", async () => {
  const user = userEvent.setup();
  render(<AiConfirmHost />);
  await waitFor(() => expect(mocks.events.has("ai:confirm")).toBe(true));

  act(() => mocks.events.get("ai:confirm")?.({ payload: { id: "confirm-1", tool: "save_project", args: { path: "/a.ecproj" } } }));
  const dialog = await screen.findByRole("alertdialog");
  expect(dialog.textContent).toContain("save_project");
  expect(dialog.textContent).toContain("/a.ecproj");
  await user.click(screen.getByRole("button", { name: "Ausführen" }));
  expect(mocks.invoke).toHaveBeenCalledWith("ai_confirm", { id: "confirm-1", approve: true });

  act(() => mocks.events.get("ai:confirm")?.({ payload: { id: "confirm-2", tool: "command_batch", args: { steps: [{ id: "layer.newText" }, { id: "file.save" }] } } }));
  expect((await screen.findByRole("alertdialog")).textContent).toContain("Die KI möchte layer.newText, file.save ausführen");
  await user.click(screen.getByRole("button", { name: "Ablehnen" }));
  expect(mocks.invoke).toHaveBeenCalledWith("ai_confirm", { id: "confirm-2", approve: false });
  expect(mocks.invoke).not.toHaveBeenCalledWith("ai_confirm", { id: "confirm-1", approve: false });
  await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
});

it("names an MCP client as the origin and reports an expired request", async () => {
  mocks.invoke.mockImplementation(async () => false);
  const user = userEvent.setup();
  render(<AiConfirmHost />);
  await waitFor(() => expect(mocks.events.has("ai:confirm")).toBe(true));

  act(() => mocks.events.get("ai:confirm")?.({ payload: { id: "confirm-9", tool: "save_project", args: {}, origin: "mcp" } }));
  const dialog = await screen.findByRole("alertdialog");
  expect(dialog.textContent).toContain("Ein MCP-Client möchte");
  await user.click(screen.getByRole("button", { name: "Ausführen" }));
  await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith("Die Rückfrage ist abgelaufen und wurde abgelehnt."));
});
