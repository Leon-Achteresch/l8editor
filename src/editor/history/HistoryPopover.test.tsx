import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, expect, it, vi } from "vitest";
import { HistoryPopover } from "./HistoryPopover";

const mocks = vi.hoisted(() => ({ engineCall: vi.fn() }));
vi.mock("../lib/engine", () => ({ engineCall: mocks.engineCall }));

const execute = vi.fn();
const state = (id: string, label: string, options = {}) => ({ id, index: 0, label, parent: null, depth: 0, current: false, line: true, ...options });
const states = [state("0", "Original"), state("1", "New Text Layer"), state("2", "Split Layer", { current: true }), state("3", "Ripple Delete"), state("4", "Unbekannt", { line: false })];

beforeEach(() => {
  execute.mockReset().mockResolvedValue(true);
  mocks.engineCall.mockReset().mockResolvedValue({ states, current: 2, branches: 1 });
});

function setup(busy = false) {
  render(<QueryClientProvider client={new QueryClient()}>
    <HistoryPopover open onOpenChange={vi.fn()} revision={1} busy={busy} disabled={false} execute={execute} />
  </QueryClientProvider>);
  return userEvent.setup();
}

it("lists the newest step first in German and marks the current one", async () => {
  setup();
  const steps = await screen.findByRole("list", { name: "Schritte, neueste zuerst" });
  expect([...steps.querySelectorAll("li")].map((item) => item.textContent)).toEqual(["Gelöscht und Lücke geschlossen", "Ebene geteilt", "Neuer Text", "Projekt geöffnet"]);
  expect(screen.getByRole("button", { name: "Ebene geteilt" }).getAttribute("aria-current")).toBe("step");
  expect(screen.getByRole("list", { name: "Verworfene Schritte" }).textContent).toBe("Unbekannt");
});

it("jumps to a step and reloads the list, but not to the current one", async () => {
  const user = setup();
  await user.click(await screen.findByRole("button", { name: "Ebene geteilt" }));
  expect(execute).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "Projekt geöffnet" }));
  expect(execute).toHaveBeenCalledExactlyOnceWith("edit.history.goto", { id: "0" });
  await waitFor(() => expect(mocks.engineCall).toHaveBeenCalledTimes(2));
});

it("offers a retry when the history cannot be read", async () => {
  mocks.engineCall.mockRejectedValueOnce(new Error("offline"));
  const user = setup();
  await user.click(await screen.findByRole("button", { name: "Erneut laden" }));
  expect(await screen.findByRole("button", { name: "Neuer Text" })).toBeTruthy();
});

it("blocks jumps while the editor is busy", async () => {
  setup(true);
  expect(await screen.findByRole("button", { name: "Neuer Text" })).toHaveProperty("disabled", true);
});
